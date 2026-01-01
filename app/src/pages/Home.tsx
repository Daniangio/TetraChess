import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ensureAnonAuth, maybeConnectEmulators } from "../firebase";
import { createGameAndJoin, joinGame } from "../lib/firestoreGames";
import type { Role } from "../types";

const LS_NAME = "tetrachess_name";
const LS_ROLE = "tetrachess_role";

function roleLabel(role: Role) {
  return role === "PK" ? "Pedoni" : "Pezzi + Re";
}

export default function Home() {
  const nav = useNavigate();
  const [uid, setUid] = useState<string | null>(null);

  const [name, setName] = useState<string>(() => localStorage.getItem(LS_NAME) ?? "");
  const [preferredRole, setPreferredRole] = useState<Role>(() => (localStorage.getItem(LS_ROLE) as Role) ?? "PK");

  const [joinId, setJoinId] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    maybeConnectEmulators();
    ensureAnonAuth().then(setUid).catch((e) => setMsg(String(e)));
  }, []);

  useEffect(() => {
    localStorage.setItem(LS_NAME, name);
  }, [name]);

  useEffect(() => {
    localStorage.setItem(LS_ROLE, preferredRole);
  }, [preferredRole]);

  const canProceed = useMemo(() => Boolean(uid) && !busy && name.trim().length > 0, [uid, busy, name]);

  async function onCreate() {
    if (!uid) return;
    setBusy(true);
    setMsg(null);
    try {
      const gameId = await createGameAndJoin(uid, name, preferredRole);
      nav(`/game/${gameId}`);
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function onJoin() {
    if (!uid) return;
    const gameId = joinId.trim();
    if (!gameId) return;

    setBusy(true);
    setMsg(null);
    try {
      await joinGame(gameId, uid, name, preferredRole);
      nav(`/game/${gameId}`);
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(false);
    }
  }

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
            <div className="text-sm font-medium text-slate-700">Ruolo desiderato</div>
            <div className="mt-2 flex flex-col gap-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="radio"
                  name="role"
                  checked={preferredRole === "PK"}
                  onChange={() => setPreferredRole("PK")}
                />
                <div>
                  <div className="font-semibold">Pedoni</div>
                  <div className="text-xs text-slate-500">Muovi solo i pedoni (quando tocca al ruolo)</div>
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
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <div className="font-semibold">Il tuo UID (anonimo)</div>
          <div className="mt-1 font-mono text-xs">{uid ?? "Accesso anonimo in corso…"}</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="text-sm font-semibold text-slate-700">Crea una partita</div>
          <p className="mt-1 text-sm text-slate-600">
            Crei una partita e vieni assegnato al ruolo scelto (prima sul Bianco).
          </p>

          <button
            onClick={onCreate}
            disabled={!canProceed}
            className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2.5 font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
          >
            Crea partita ({roleLabel(preferredRole)})
          </button>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
          <div className="text-sm font-semibold text-slate-700">Entra in una partita</div>
          <p className="mt-1 text-sm text-slate-600">Incolla l’ID della partita (gameId).</p>

          <input
            value={joinId}
            onChange={(e) => setJoinId(e.target.value)}
            placeholder="Es. AbCdEf123..."
            className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none focus:border-slate-400"
          />

          <button
            onClick={onJoin}
            disabled={!canProceed || !joinId.trim()}
            className="mt-3 w-full rounded-xl bg-white px-4 py-2.5 font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Entra come {roleLabel(preferredRole)}
          </button>
        </div>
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
          <li>Il link partita è semplicemente il <span className="font-mono text-xs">gameId</span>.</li>
          <li>Ogni lato alterna: <b>Pedoni</b> ↔ <b>Pezzi+Re</b>.</li>
          <li>I posti disponibili per ruolo sono 2 (Bianco e Nero).</li>
        </ul>
      </div>
    </div>
  );
}
