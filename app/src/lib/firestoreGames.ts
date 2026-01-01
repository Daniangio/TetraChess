import {
  addDoc,
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { Chess, type Square } from "chess.js";
import { db } from "../firebase";
import type { GameDoc, Players, Role } from "../types";
import { roleAllowsPiece, toggleRole } from "./chessRole";

const GAMES = collection(db, "games");

// Ordine slot per ruolo scelto (prima Bianco poi Nero)
const SLOT_ORDER_PK: (keyof Players)[] = ["wPK", "bPK"];
const SLOT_ORDER_OTH: (keyof Players)[] = ["wOTH", "bOTH"];

function normalizeName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  return (n || "Giocatore").slice(0, 20);
}

export function getMyRole(players: Players, uid: string): keyof Players | null {
  const keys: (keyof Players)[] = ["wPK", "wOTH", "bPK", "bOTH"];
  for (const k of keys) if (players[k] === uid) return k;
  return null;
}

export function requiredRoleForSide(data: GameDoc, side: "w" | "b"): Role {
  return side === "w" ? data.nextRoleW : data.nextRoleB;
}

export function userCanMoveNow(data: GameDoc, uid: string): { ok: boolean; reason?: string } {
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

export async function createGameAndJoin(uid: string, name: string, preferredRole: Role): Promise<string> {
  const chess = new Chess();

  // Nel create assegniamo subito Bianco nello slot del ruolo scelto
  const slot: keyof Players = preferredRole === "PK" ? "wPK" : "wOTH";

  const initial: GameDoc = {
    createdAt: serverTimestamp(),
    status: "lobby",
    fen: chess.fen(),
    nextRoleW: "PK",
    nextRoleB: "PK",
    players: { [slot]: uid },
    playerNames: { [uid]: normalizeName(name) },
    moveCount: 0,
  };

  const ref = await addDoc(GAMES, initial);
  return ref.id;
}

export async function joinGame(gameId: string, uid: string, name: string, preferredRole: Role): Promise<void> {
  const gameRef = doc(db, "games", gameId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef);
    if (!snap.exists()) throw new Error("Partita non trovata.");

    const data = snap.data() as GameDoc;
    const players = { ...(data.players ?? {}) };
    const playerNames = { ...(data.playerNames ?? {}) };

    // Se sei già dentro: aggiorna solo nome
    if (Object.values(players).includes(uid)) {
      playerNames[uid] = normalizeName(name);
      tx.update(gameRef, { playerNames });
      return;
    }

    const order = preferredRole === "PK" ? SLOT_ORDER_PK : SLOT_ORDER_OTH;
    const slot = order.find((k) => !players[k]);
    if (!slot) throw new Error("Quel ruolo è già pieno (su bianco e nero).");

    players[slot] = uid;
    playerNames[uid] = normalizeName(name);

    const full =
      Boolean(players.wPK) &&
      Boolean(players.wOTH) &&
      Boolean(players.bPK) &&
      Boolean(players.bOTH);

    tx.update(gameRef, {
      players,
      playerNames,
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

    const patch: Partial<GameDoc> = {
      fen: nextFen,
      lastMove: { uci, san, byUid: uid, at: Date.now() },
      moveCount: (data.moveCount ?? 0) + 1,
      ...(side === "w"
        ? { nextRoleW: toggleRole(data.nextRoleW) }
        : { nextRoleB: toggleRole(data.nextRoleB) }),
    };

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
