import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createGameAndJoin, subscribeMyGames, type GameSummary } from "../lib/firestoreGames";
import type { PlayerSlot } from "../types";
import { slotLabelIT } from "../lib/chessRole";
import { useAuthUser } from "../lib/useAuth";

const LS_NAME = "tetrachess_name";
const LS_SLOT = "tetrachess_slot";

const SLOT_OPTIONS: PlayerSlot[] = ["wPK", "wOTH", "bPK", "bOTH"];

export default function Home() {
  const nav = useNavigate();
  const { user } = useAuthUser();
  const uid = user?.uid ?? null;

  const [name, setName] = useState<string>(() => localStorage.getItem(LS_NAME) ?? "");
  const [preferredSlot, setPreferredSlot] = useState<PlayerSlot>(
    () => (localStorage.getItem(LS_SLOT) as PlayerSlot) ?? "wPK"
  );

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [myGames, setMyGames] = useState<GameSummary[]>([]);

  useEffect(() => {
    if (!name.trim() && user?.displayName) {
      setName(user.displayName);
    }
  }, [name, user]);

  useEffect(() => {
    localStorage.setItem(LS_NAME, name);
  }, [name]);

  useEffect(() => {
    localStorage.setItem(LS_SLOT, preferredSlot);
  }, [preferredSlot]);

  useEffect(() => {
    if (!uid) return;
    return subscribeMyGames(uid, setMyGames);
  }, [uid]);

  const canProceed = useMemo(() => Boolean(uid) && !busy && name.trim().length > 0, [uid, busy, name]);

  async function onCreate() {
    if (!uid) return;
    setBusy(true);
    setMsg(null);
    try {
      const gameId = await createGameAndJoin(uid, name, preferredSlot);
      nav(`/game/${gameId}`);
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  }

  const gamesWithFlags = useMemo(() => {
    if (!uid) return [];
    return myGames.map((g) => {
      const playerUids = Object.values(g.players ?? {});
      const isPlayer = playerUids.includes(uid);
      const isInvited = (g.invitedUids ?? []).includes(uid) && !isPlayer;
      return { ...g, isPlayer, isInvited };
    });
  }, [myGames, uid]);

  const activeGames = useMemo(
    () => gamesWithFlags.filter((g) => g.status !== "completed"),
    [gamesWithFlags]
  );

  const historyGames = useMemo(
    () => gamesWithFlags.filter((g) => g.status === "completed" && g.isPlayer),
    [gamesWithFlags]
  );

  return (
    <div className="grid gap-6">
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="text-sm font-semibold text-slate-700">Il tuo profilo (solo per questa partita)</div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Nome</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Es. Dani"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none focus:border-slate-400"
            />
            <div className="mt-1 text-xs text-slate-500">
              Salvato nel browser e scritto dentro la partita.
            </div>
          </div>

          <div>
            <div className="text-sm font-medium text-slate-700">Posizione desiderata</div>
            <div className="mt-2 grid gap-2">
              {SLOT_OPTIONS.map((slot) => (
                <label
                  key={slot}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  <input
                    type="radio"
                    name="slot"
                    checked={preferredSlot === slot}
                    onChange={() => setPreferredSlot(slot)}
                  />
                  <div>
                    <div className="font-semibold">{slotLabelIT(slot)}</div>
                    <div className="text-xs text-slate-500">Scegli colore e ruolo</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <div className="font-semibold">Il tuo UID</div>
          <div className="mt-1 font-mono text-xs">{uid ?? "Accesso in corso…"}</div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="text-sm font-semibold text-slate-700">Le tue partite attive</div>
        {activeGames.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Nessuna partita in corso.</p>
        ) : (
          <div className="mt-3 grid gap-2">
            {activeGames.map((g) => (
              <button
                key={g.id}
                onClick={() => nav(`/game/${g.id}`)}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm shadow-sm hover:bg-slate-50"
              >
                <div>
                  <div className="font-semibold text-slate-800">Partita {g.id}</div>
                  <div className="text-xs text-slate-500">
                    Stato: {g.status} • Mosse: {g.moveCount ?? 0}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {g.isInvited ? "Invito" : g.isPlayer ? "Rientra" : "Apri"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="text-sm font-semibold text-slate-700">Crea una partita</div>
          <p className="mt-1 text-sm text-slate-600">
            Crei una partita e vieni assegnato al posto scelto (selezione colore+ruolo).
          </p>

          <button
            onClick={onCreate}
            disabled={!canProceed}
            className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2.5 font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
          >
            Crea partita ({slotLabelIT(preferredSlot)})
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="text-sm font-semibold text-slate-700">Storico</div>
        {historyGames.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Nessuna partita completata.</p>
        ) : (
          <div className="mt-3 grid gap-2">
            {historyGames.map((g) => (
              <button
                key={g.id}
                onClick={() => nav(`/game/${g.id}`)}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm shadow-sm hover:bg-slate-50"
              >
                <div>
                  <div className="font-semibold text-slate-800">Partita {g.id}</div>
                  <div className="text-xs text-slate-500">
                    Completata • Mosse: {g.moveCount ?? 0}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-500">Rivedi</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {msg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <div className="font-semibold">Errore</div>
          <div className="mt-1 break-words">{msg}</div>
        </div>
      )}

      <div className="rounded-2xl bg-white p-5 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
        <div className="font-semibold">Come funziona</div>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">
          <li>Le partite appaiono qui quando sei invitato o già giocatore.</li>
          <li>Ogni lato alterna: <b>Pedoni</b> ↔ <b>Pezzi+Re</b>.</li>
          <li>I posti disponibili sono 4: Bianco/Nero × Pedoni/Pezzi+Re.</li>
        </ul>
      </div>
    </div>
  );
}
