import React from "react";
import { Routes, Route, Navigate, Link } from "react-router-dom";
import Home from "./pages/Home";
import Game from "./pages/Game";

export default function App() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-baseline gap-3">
            <Link to="/" className="text-2xl font-extrabold tracking-tight">
              TetraChess
            </Link>
            <span className="rounded-full bg-slate-900/5 px-2.5 py-1 text-xs font-medium text-slate-700">
              4 giocatori • ruoli alternati
            </span>
          </div>

          <div className="text-sm text-slate-600">
            Pedoni ↔ Pezzi+Re (a turni) • tempo reale via Firebase
          </div>
        </header>

        <main className="mt-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/game/:gameId" element={<Game />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <footer className="mt-10 text-xs text-slate-500">
          v0 — prototipo • se qualcosa si rompe, manda screenshot + console.
        </footer>
      </div>
    </div>
  );
}
