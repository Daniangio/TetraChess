import React, { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { Chessboard, type Piece } from "react-chessboard";
import { Chess } from "chess.js";

import { db, ensureAnonAuth, maybeConnectEmulators } from "../firebase";
import type { GameDoc, Role } from "../types";
import {
  getMyRole,
  joinGame,
  requiredRoleForSide,
  submitMove,
  userCanMoveNow,
} from "../lib/firestoreGames";
import { roleLabelIT } from "../lib/chessRole";

const LS_NAME = "tetrachess_name";
const LS_ROLE = "tetrachess_role";

function prettyName(game: GameDoc | null, uid?: string | null) {
  if (!uid) return "—";
  const n = game?.playerNames?.[uid];
  return n ?? `${uid.slice(0, 6)}…`;
}

function slotLabelIT(slot: string) {
  const color = slot.startsWith("w") ? "Bianco" : "Nero";
  const role = slot.endsWith("PK") ? "Pedoni" : "Pezzi + Re";
  return `${color} — ${role}`;
}

export default function Game() {
  const { gameId } = useParams();
  const [uid, setUid] = useState<string | null>(null);

  const [game, setGame] = useState<GameDoc | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Join form
  const [name, setName] = useState<string>(() => localStorage.getItem(LS_NAME) ?? "");
  const [preferredRole, setPreferredRole] = useState<Role>(() => (localStorage.getItem(LS_ROLE) as Role) ?? "PK");
  const [joining, setJoining] = useState(false);

  useEffect(() => { localStorage.setItem(LS_NAME, name); }, [name]);
  useEffect(() => { localStorage.setItem(LS_ROLE, preferredRole); }, [preferredRole]);

  useEffect(() => {
    maybeConnectEmulators();
    ensureAnonAuth().then(setUid).catch((e) => setErr(String(e)));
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
      await joinGame(gameId, uid, name, preferredRole);
      setInfo("Sei entrato nella partita!");
    } catch (e) {
      setErr(String(e));
    } finally {
      setJoining(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setInfo("Link copiato negli appunti.");
    } catch {
      setInfo("Non riesco a copiare automaticamente. Copia dalla barra indirizzi.");
    }
  }

  if (!gameId) return <div>gameId mancante.</div>;

  const showJoinPanel = Boolean(game && uid && !mySlot);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        {game ? (
          <Chessboard position={game.fen} onPieceDrop={onPieceDrop} />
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
            <button
              onClick={copyLink}
              className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white shadow-sm"
            >
              Copia link
            </button>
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
              Scegli nome e ruolo. Verrai assegnato al primo slot libero compatibile.
            </p>

            <label className="mt-3 block text-sm font-medium text-slate-700">Nome</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none focus:border-slate-400"
              placeholder="Es. Dani"
            />

            <div className="mt-3 text-sm font-medium text-slate-700">Ruolo</div>
            <div className="mt-2 grid gap-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="radio"
                  name="role"
                  checked={preferredRole === "PK"}
                  onChange={() => setPreferredRole("PK")}
                />
                <div>
                  <div className="font-semibold">Pedoni</div>
                  <div className="text-xs text-slate-500">Muovi solo i pedoni</div>
                </div>
              </label>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="radio"
                  name="role"
                  checked={preferredRole === "OTH"}
                  onChange={() => setPreferredRole("OTH")}
                />
                <div>
                  <div className="font-semibold">Pezzi + Re</div>
                  <div className="text-xs text-slate-500">Muovi tutti i pezzi non-pedone + il Re</div>
                </div>
              </label>
            </div>

            <button
              onClick={onJoin}
              disabled={joining || !name.trim()}
              className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2.5 font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
            >
              {joining ? "Ingresso in corso…" : "Entra"}
            </button>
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

          <div className="mt-3 text-xs text-slate-500">
            Torna alla <Link to="/" className="underline">Home</Link> per creare/entrare più facilmente.
          </div>
        </div>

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
