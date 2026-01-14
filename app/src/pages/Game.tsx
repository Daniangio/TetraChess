import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { Chessboard, type Piece } from "react-chessboard";
import { Chess } from "chess.js";

import { db } from "../firebase";
import type { GameDoc, GameResult, PlayerSlot } from "../types";
import {
  deleteGame,
  getMyRole,
  invitePlayer,
  joinGame,
  requiredRoleForSide,
  submitMove,
  userCanMoveNow,
} from "../lib/firestoreGames";
import { roleLabelIT, slotLabelIT } from "../lib/chessRole";
import { useAuthUser } from "../lib/useAuth";
import { searchUsers, type UserProfile } from "../lib/users";

const LS_NAME = "tetrachess_name";
const LS_SLOT = "tetrachess_slot";
const SLOT_OPTIONS: PlayerSlot[] = ["wPK", "wOTH", "bPK", "bOTH"];

function prettyName(game: GameDoc | null, uid?: string | null) {
  if (!uid) return "—";
  const n = game?.playerNames?.[uid];
  return n ?? `${uid.slice(0, 6)}…`;
}

function resultLabel(result?: GameResult): string {
  if (!result) return "Partita conclusa.";
  switch (result.outcome) {
    case "checkmate":
      return `Scacco matto — vince ${result.winner === "w" ? "Bianco" : "Nero"}.`;
    case "stalemate":
      return "Patta per stallo.";
    case "threefold":
      return "Patta per tripla ripetizione.";
    case "insufficient":
      return "Patta per materiale insufficiente.";
    case "fiftyMove":
      return "Patta per regola delle 50 mosse.";
    case "draw":
    default:
      return "Patta.";
  }
}

export default function Game() {
  const { gameId } = useParams();
  const nav = useNavigate();
  const { user } = useAuthUser();
  const uid = user?.uid ?? null;

  const [game, setGame] = useState<GameDoc | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [backfilled, setBackfilled] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);

  // Join form
  const [name, setName] = useState<string>(() => localStorage.getItem(LS_NAME) ?? "");
  const [preferredSlot, setPreferredSlot] = useState<PlayerSlot>(
    () => (localStorage.getItem(LS_SLOT) as PlayerSlot) ?? "wPK"
  );
  const [joining, setJoining] = useState(false);

  useEffect(() => { localStorage.setItem(LS_NAME, name); }, [name]);
  useEffect(() => { localStorage.setItem(LS_SLOT, preferredSlot); }, [preferredSlot]);
  useEffect(() => {
    if (!name.trim() && user?.displayName) setName(user.displayName);
  }, [name, user]);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const [boardWidth, setBoardWidth] = useState(520);

  useEffect(() => {
    const el = boardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const width = Math.max(280, Math.min(520, el.clientWidth));
      setBoardWidth(width);
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!gameId) return;
    const ref = doc(db, "games", gameId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setErr("Partita non trovata.");
          return;
        }
        setGame(snap.data() as GameDoc);
      },
      (e) => setErr(String(e))
    );
    return () => unsub();
  }, [gameId]);

  const mySlot = useMemo(() => (game && uid ? getMyRole(game.players, uid) : null), [game, uid]);

  const chess = useMemo(() => (game ? new Chess(game.fen) : null), [game]);
  const turnSide = chess?.turn() ?? "w";
  const reqRole = game ? requiredRoleForSide(game, turnSide) : "PK";

  const can = useMemo(() => {
    if (!game || !uid) return { ok: false, reason: "Caricamento…" };
    return userCanMoveNow(game, uid);
  }, [game, uid]);

  const freeSlots = useMemo(() => {
    if (!game) return [];
    return SLOT_OPTIONS.filter((slot) => !game.players?.[slot]);
  }, [game]);

  useEffect(() => {
    if (!game) return;
    if (freeSlots.length === 0) return;
    if (!freeSlots.includes(preferredSlot)) {
      setPreferredSlot(freeSlots[0]);
    }
  }, [game, freeSlots, preferredSlot]);

  useEffect(() => {
    if (backfilled) return;
    if (!gameId || !game || !uid || !mySlot) return;
    if (game.playerUids?.includes(uid)) {
      setBackfilled(true);
      return;
    }
    void joinGame(gameId, uid, name, preferredSlot)
      .catch(() => null)
      .finally(() => setBackfilled(true));
  }, [backfilled, game, gameId, mySlot, name, preferredSlot, uid]);

  // ✅ MUST be sync and return boolean
  function onPieceDrop(sourceSquare: any, targetSquare: any, _piece: Piece): boolean {
    if (!gameId || !uid || !game) return false;

    setErr(null);
    setInfo(null);

    // blocco immediato se non è il tuo turno/ruolo
    const canNow = userCanMoveNow(game, uid);
    if (!canNow.ok) {
      setErr(canNow.reason ?? "Mossa non permessa.");
      return false;
    }

    // accetta il drop in UI, poi prova a committare; se fallisce, la board si riallinea a game.fen
    void submitMove(gameId, uid, sourceSquare, targetSquare)
      .then(() => setInfo("Mossa inviata."))
      .catch((e) => setErr(String(e)));

    return true;
  }

  async function onJoin() {
    if (!gameId || !uid) return;
    if (!name.trim()) {
      setErr("Inserisci un nome prima di entrare.");
      return;
    }
    setErr(null);
    setInfo(null);
    setJoining(true);
    try {
      await joinGame(gameId, uid, name, preferredSlot);
      setInfo("Sei entrato nella partita!");
    } catch (e) {
      setErr(String(e));
    } finally {
      setJoining(false);
    }
  }

  async function onSearch() {
    const term = searchTerm.trim();
    if (!term) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    setInviteMsg(null);
    try {
      const results = await searchUsers(term);
      setSearchResults(results);
    } catch (e) {
      setInviteMsg(String(e));
    } finally {
      setSearching(false);
    }
  }

  async function onInvite(targetUid: string) {
    if (!gameId || !uid) return;
    setInviteMsg(null);
    try {
      await invitePlayer(gameId, uid, targetUid);
      setInviteMsg("Invito inviato.");
    } catch (e) {
      setInviteMsg(String(e));
    }
  }

  async function onDelete() {
    if (!gameId) return;
    if (!window.confirm("Eliminare definitivamente la partita?")) return;
    try {
      await deleteGame(gameId);
      nav("/");
    } catch (e) {
      setErr(String(e));
    }
  }

  if (!gameId) return <div>gameId mancante.</div>;

  const showJoinPanel = Boolean(game && uid && !mySlot && game.status !== "completed");
  const isCreator = Boolean(game && uid && game.createdBy === uid);
  const playerUids = new Set(Object.values(game?.players ?? {}));
  const invitedUids = game?.invitedUids ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
      <div ref={boardRef} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        {game ? (
          <Chessboard position={game.fen} onPieceDrop={onPieceDrop} boardWidth={boardWidth} />
        ) : (
          <div className="p-8 text-center text-slate-600">Caricamento scacchiera…</div>
        )}
      </div>

      <div className="grid gap-4">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-700">Partita</div>
              <div className="mt-1 font-mono text-xs text-slate-600">{gameId}</div>
            </div>
            {isCreator && (
              <button
                onClick={onDelete}
                className="rounded-xl bg-rose-600 px-3 py-2 text-sm font-semibold text-white shadow-sm"
              >
                Elimina
              </button>
            )}
          </div>

          <div className="mt-4 rounded-xl bg-slate-50 p-3">
            <div className="text-xs font-semibold text-slate-700">Tu</div>
            <div className="mt-1 text-sm">
              <span className="font-semibold">{prettyName(game, uid)}</span>
              <span className="ml-2 text-xs text-slate-500">(UID: {uid?.slice(0, 8)}…)</span>
            </div>
            <div className="mt-2 text-sm text-slate-700">
              Slot: <b>{mySlot ? slotLabelIT(mySlot) : "non assegnato"}</b>
            </div>
          </div>
        </div>

        {showJoinPanel && (
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-700">Entra in partita</div>
            <p className="mt-1 text-sm text-slate-600">
              Scegli nome e posto libero (colore + ruolo). Se occupato riceverai un errore.
            </p>

            <label className="mt-3 block text-sm font-medium text-slate-700">Nome</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none focus:border-slate-400"
              placeholder="Es. Dani"
            />

            <div className="mt-3 text-sm font-medium text-slate-700">Posto</div>
            <div className="mt-2 grid gap-2">
              {(freeSlots.length > 0 ? freeSlots : SLOT_OPTIONS).map((slot) => (
                <label key={slot} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <input
                    type="radio"
                    name="slot"
                    checked={preferredSlot === slot}
                    onChange={() => setPreferredSlot(slot)}
                    disabled={!freeSlots.includes(slot)}
                  />
                  <div>
                    <div className="font-semibold">{slotLabelIT(slot)}</div>
                    <div className="text-xs text-slate-500">
                      {freeSlots.includes(slot) ? "Disponibile" : "Occupato"}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <button
              onClick={onJoin}
              disabled={joining || !name.trim() || freeSlots.length === 0}
              className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2.5 font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
            >
              {freeSlots.length === 0 ? "Posti esauriti" : joining ? "Ingresso in corso…" : "Entra"}
            </button>
          </div>
        )}

        {game?.status === "completed" && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 shadow-sm">
            <div className="text-sm font-semibold text-amber-900">Risultato finale</div>
            <div className="mt-2">{resultLabel(game.result)}</div>
          </div>
        )}

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="text-sm font-semibold text-slate-700">Turno</div>
          <div className="mt-1 text-lg font-extrabold">{turnSide === "w" ? "Bianco" : "Nero"}</div>
          <div className="mt-1 text-sm text-slate-700">
            Ruolo richiesto: <b>{roleLabelIT(reqRole)}</b>
          </div>

          <div className="mt-3 text-sm text-slate-700">
            {can.ok ? (
              <span className="font-semibold text-emerald-700">✅ Puoi muovere ora.</span>
            ) : (
              <span className="text-rose-700">⛔ {can.reason}</span>
            )}
          </div>

          {game?.lastMove && (
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
              <div className="text-xs font-semibold text-slate-700">Ultima mossa</div>
              <div className="mt-1">
                <b>{game.lastMove.san}</b>{" "}
                <span className="font-mono text-xs text-slate-500">({game.lastMove.uci})</span>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="text-sm font-semibold text-slate-700">Giocatori</div>
          <ul className="mt-3 space-y-2 text-sm">
            {(["wPK", "wOTH", "bPK", "bOTH"] as const).map((slot) => {
              const u = game?.players?.[slot];
              const n = u ? (game?.playerNames?.[u] ?? `${u.slice(0, 6)}…`) : "—";
              return (
                <li key={slot} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                  <div className="text-slate-700">{slotLabelIT(slot)}</div>
                  <div className="font-semibold text-slate-900">{n}</div>
                </li>
              );
            })}
          </ul>

        </div>

        {isCreator && (
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="text-sm font-semibold text-slate-700">Invita giocatori</div>
            <p className="mt-1 text-sm text-slate-600">
              Cerca per email o username (match esatto).
            </p>

            <div className="mt-3 flex gap-2">
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void onSearch();
                }}
                placeholder="es. dani o dani@email.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none focus:border-slate-400"
              />
              <button
                onClick={onSearch}
                disabled={searching || !searchTerm.trim()}
                className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
              >
                Cerca
              </button>
            </div>

            {searching && (
              <div className="mt-3 text-xs text-slate-500">Ricerca in corso…</div>
            )}

            {searchResults.length > 0 && (
              <div className="mt-3 grid gap-2">
                {searchResults.map((r) => {
                  const alreadyPlayer = playerUids.has(r.uid);
                  const alreadyInvited = invitedUids.includes(r.uid);
                  const isSelf = uid === r.uid;
                  const disabled = alreadyPlayer || alreadyInvited || isSelf;
                  const label =
                    r.displayName ||
                    r.email ||
                    `${r.uid.slice(0, 6)}…`;

                  return (
                    <div key={r.uid} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                      <div>
                        <div className="font-semibold text-slate-800">{label}</div>
                        <div className="text-xs text-slate-500">{r.email ?? r.uid}</div>
                      </div>
                      <button
                        onClick={() => onInvite(r.uid)}
                        disabled={disabled}
                        className="rounded-full bg-slate-900/10 px-3 py-1 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {alreadyPlayer ? "In partita" : alreadyInvited ? "Invitato" : isSelf ? "Tu" : "Invita"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-3 text-xs text-slate-500">
              Inviti inviati: {invitedUids.length}
            </div>

            {inviteMsg && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                {inviteMsg}
              </div>
            )}
          </div>
        )}

        {info && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            {info}
          </div>
        )}
        {err && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <div className="font-semibold">Errore</div>
            <div className="mt-1 break-words">{err}</div>
          </div>
        )}
      </div>
    </div>
  );
}
