import {
  addDoc,
  collection,
  doc,
  deleteDoc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { Chess, type Square } from "chess.js";
import { db } from "../firebase";
import type { GameDoc, GameResult, PlayerSlot, Players, Role } from "../types";
import { roleAllowsPiece, toggleRole } from "./chessRole";

const GAMES = collection(db, "games");

const ALL_SLOTS: PlayerSlot[] = ["wPK", "wOTH", "bPK", "bOTH"];

function normalizeName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  return (n || "Giocatore").slice(0, 20);
}

export function getMyRole(players: Players, uid: string): PlayerSlot | null {
  const keys: PlayerSlot[] = ["wPK", "wOTH", "bPK", "bOTH"];
  for (const k of keys) if (players[k] === uid) return k;
  return null;
}

export function requiredRoleForSide(data: GameDoc, side: "w" | "b"): Role {
  return side === "w" ? data.nextRoleW : data.nextRoleB;
}

export function userCanMoveNow(data: GameDoc, uid: string): { ok: boolean; reason?: string } {
  if (data.status === "completed") return { ok: false, reason: "La partita è terminata." };
  if (data.status !== "active") return { ok: false, reason: "La partita non è ancora iniziata." };

  const chess = new Chess(data.fen);
  const side = chess.turn(); // 'w' | 'b'
  const req = requiredRoleForSide(data, side);

  const my = getMyRole(data.players, uid);
  if (!my) return { ok: false, reason: "Non sei assegnato come giocatore in questa partita." };

  const mySide = my.startsWith("w") ? "w" : "b";
  if (mySide !== side) return { ok: false, reason: "Non è il turno del tuo colore." };

  const myRole: Role = my.endsWith("PK") ? "PK" : "OTH";
  if (myRole !== req) return { ok: false, reason: `Ora deve muovere il ruolo: ${req}.` };

  return { ok: true };
}

export async function createGameAndJoin(uid: string, name: string, slot: PlayerSlot): Promise<string> {
  const chess = new Chess();

  const initial: GameDoc = {
    createdAt: serverTimestamp(),
    createdBy: uid,
    status: "lobby",
    fen: chess.fen(),
    nextRoleW: "PK",
    nextRoleB: "PK",
    players: { [slot]: uid },
    playerNames: { [uid]: normalizeName(name) },
    playerUids: [uid],
    invitedUids: [],
    moveCount: 0,
  };

  const ref = await addDoc(GAMES, initial);
  return ref.id;
}

export async function joinGame(gameId: string, uid: string, name: string, preferredSlot?: PlayerSlot): Promise<void> {
  const gameRef = doc(db, "games", gameId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Partita non trovata.");

    const data = snap.data() as GameDoc;
    const players = { ...(data.players ?? {}) };
    const playerNames = { ...(data.playerNames ?? {}) };
    const invited = (data.invitedUids ?? []).filter((u) => u !== uid);

    const nextUids = new Set(data.playerUids ?? []);

    // Se sei già dentro: aggiorna solo nome
    if (Object.values(players).includes(uid)) {
      playerNames[uid] = normalizeName(name);
      nextUids.add(uid);
      tx.update(gameRef, { playerNames, playerUids: Array.from(nextUids), invitedUids: invited });
      return;
    }

    const slot = preferredSlot ?? ALL_SLOTS.find((k) => !players[k]);
    if (!slot) throw new Error("Tutti i posti sono già occupati.");
    if (players[slot]) throw new Error("Quel posto non è disponibile.");

    players[slot] = uid;
    playerNames[uid] = normalizeName(name);
    nextUids.add(uid);

    const full =
      Boolean(players.wPK) &&
      Boolean(players.wOTH) &&
      Boolean(players.bPK) &&
      Boolean(players.bOTH);

    tx.update(gameRef, {
      players,
      playerNames,
      playerUids: Array.from(nextUids),
      invitedUids: invited,
      status: full ? "active" : data.status,
    });
  });
}

export async function submitMove(gameId: string, uid: string, from: Square, to: Square, promotion?: string) {
  const gameRef = doc(db, "games", gameId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Partita non trovata.");

    const data = snap.data() as GameDoc;
    const can = userCanMoveNow(data, uid);
    if (!can.ok) throw new Error(can.reason ?? "Mossa non permessa.");

    const chess = new Chess(data.fen);
    const side = chess.turn(); // w|b
    const reqRole = requiredRoleForSide(data, side);

    const piece = chess.get(from);
    if (!piece) throw new Error("Nessun pezzo sulla casella di partenza.");

    if (!roleAllowsPiece(reqRole, piece.type)) {
      throw new Error("Il tuo ruolo non può muovere quel pezzo in questo turno.");
    }

    const move = chess.move({ from, to, promotion: promotion as any });
    if (!move) throw new Error("Mossa illegale (scacchi).");

    const nextFen = chess.fen();
    const uci = `${from}${to}${move.promotion ?? ""}`;
    const san = move.san;

    const result = buildResult(chess, uid);

    const patch: Partial<GameDoc> = {
      fen: nextFen,
      lastMove: { uci, san, byUid: uid, at: Date.now() },
      moveCount: (data.moveCount ?? 0) + 1,
      ...(side === "w"
        ? { nextRoleW: toggleRole(data.nextRoleW) }
        : { nextRoleB: toggleRole(data.nextRoleB) }),
    };

    if (result) {
      patch.status = "completed";
      patch.result = result;
    }

    tx.update(gameRef, patch);
  });
}

export async function startGameIfReady(gameId: string) {
  const gameRef = doc(db, "games", gameId);
  const snap = await getDoc(gameRef);
  if (!snap.exists()) return;
  const data = snap.data() as GameDoc;
  const p = data.players ?? {};

  const full = Boolean(p.wPK) && Boolean(p.wOTH) && Boolean(p.bPK) && Boolean(p.bOTH);
  if (full && data.status !== "active") {
    await updateDoc(gameRef, { status: "active" });
  }
}

export type GameSummary = GameDoc & { id: string };

export function subscribeMyGames(uid: string, onUpdate: (games: GameSummary[]) => void) {
  const byPlayer = query(GAMES, where("playerUids", "array-contains", uid));
  const byInvite = query(GAMES, where("invitedUids", "array-contains", uid));
  const playerMap = new Map<string, GameSummary>();
  const inviteMap = new Map<string, GameSummary>();

  const update = () => {
    const merged = new Map<string, GameSummary>();
    playerMap.forEach((v, k) => merged.set(k, v));
    inviteMap.forEach((v, k) => merged.set(k, v));
    const items = Array.from(merged.values());
    onUpdate(items);
  };

  const unsubPlayer = onSnapshot(byPlayer, (snap) => {
    playerMap.clear();
    snap.docs.forEach((d) => {
      playerMap.set(d.id, { id: d.id, ...(d.data() as GameDoc) });
    });
    update();
  });

  const unsubInvite = onSnapshot(byInvite, (snap) => {
    inviteMap.clear();
    snap.docs.forEach((d) => {
      inviteMap.set(d.id, { id: d.id, ...(d.data() as GameDoc) });
    });
    update();
  });

  return () => {
    unsubPlayer();
    unsubInvite();
  };
}

function buildResult(chess: Chess, byUid: string): GameResult | null {
  if (!chess.isGameOver()) return null;

  const now = Date.now();
  if (chess.isCheckmate()) {
    const winner = chess.turn() === "w" ? "b" : "w";
    return { outcome: "checkmate", winner, byUid, at: now };
  }

  if (chess.isStalemate()) {
    return { outcome: "stalemate", byUid, at: now };
  }

  if (chess.isThreefoldRepetition()) {
    return { outcome: "threefold", byUid, at: now };
  }

  if (chess.isInsufficientMaterial()) {
    return { outcome: "insufficient", byUid, at: now };
  }

  if (typeof chess.isDrawByFiftyMoves === "function" && chess.isDrawByFiftyMoves()) {
    return { outcome: "fiftyMove", byUid, at: now };
  }

  if (chess.isDraw()) {
    return { outcome: "draw", byUid, at: now };
  }

  return null;
}

export async function invitePlayer(gameId: string, inviterUid: string, targetUid: string) {
  const gameRef = doc(db, "games", gameId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Partita non trovata.");

    const data = snap.data() as GameDoc;
    if (data.createdBy && data.createdBy !== inviterUid) {
      throw new Error("Solo il creatore può invitare.");
    }

    const players = data.players ?? {};
    if (Object.values(players).includes(targetUid)) {
      throw new Error("Giocatore già presente.");
    }

    const invited = new Set(data.invitedUids ?? []);
    invited.add(targetUid);

    tx.update(gameRef, { invitedUids: Array.from(invited) });
  });
}

export async function deleteGame(gameId: string) {
  const gameRef = doc(db, "games", gameId);
  await deleteDoc(gameRef);
}
