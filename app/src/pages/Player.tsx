import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMyRole, subscribeMyGames, type GameSummary } from "../lib/firestoreGames";
import { useAuthUser } from "../lib/useAuth";

type Outcome = "win" | "loss" | "draw" | "unknown";

function outcomeLabel(outcome: Outcome): string {
  switch (outcome) {
    case "win":
      return "Vittoria";
    case "loss":
      return "Sconfitta";
    case "draw":
      return "Patta";
    default:
      return "—";
  }
}

function resultSummary(game: GameSummary, uid: string): Outcome {
  const role = getMyRole(game.players ?? {}, uid);
  if (!role || !game.result) return "unknown";
  if (game.result.outcome !== "checkmate") return "draw";

  const mySide = role.startsWith("w") ? "w" : "b";
  if (!game.result.winner) return "unknown";
  return game.result.winner === mySide ? "win" : "loss";
}

export default function Player() {
  const nav = useNavigate();
  const { user } = useAuthUser();
  const uid = user?.uid ?? null;
  const [myGames, setMyGames] = useState<GameSummary[]>([]);

  useEffect(() => {
    if (!uid) return;
    return subscribeMyGames(uid, setMyGames);
  }, [uid]);

  const completedGames = useMemo(() => {
    if (!uid) return [];
    return myGames.filter((g) => g.status === "completed" && Object.values(g.players ?? {}).includes(uid));
  }, [myGames, uid]);

  const stats = useMemo(() => {
    if (!uid) return { wins: 0, losses: 0, draws: 0 };
    let wins = 0;
    let losses = 0;
    let draws = 0;
    completedGames.forEach((g) => {
      const out = resultSummary(g, uid);
      if (out === "win") wins += 1;
      else if (out === "loss") losses += 1;
      else if (out === "draw") draws += 1;
    });
    return { wins, losses, draws };
  }, [completedGames, uid]);

  return (
    <div className="grid gap-6">
      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="text-sm font-semibold text-slate-700">Statistiche</div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3 text-center">
            <div className="text-xs text-slate-500">Vittorie</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{stats.wins}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-center">
            <div className="text-xs text-slate-500">Sconfitte</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{stats.losses}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-center">
            <div className="text-xs text-slate-500">Patte</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{stats.draws}</div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="text-sm font-semibold text-slate-700">Partite completate</div>
        {completedGames.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Nessuna partita completata.</p>
        ) : (
          <div className="mt-3 grid gap-2">
            {completedGames.map((g) => {
              const out = uid ? resultSummary(g, uid) : "unknown";
              return (
                <button
                  key={g.id}
                  onClick={() => nav(`/game/${g.id}`)}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm shadow-sm hover:bg-slate-50"
                >
                  <div>
                    <div className="font-semibold text-slate-800">Partita {g.id}</div>
                    <div className="text-xs text-slate-500">
                      {outcomeLabel(out)} • Mosse: {g.moveCount ?? 0}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">Rivedi</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
