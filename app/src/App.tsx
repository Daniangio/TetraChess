import React, { useEffect } from "react";
import { Routes, Route, Navigate, Link } from "react-router-dom";
import { signOut } from "firebase/auth";
import Home from "./pages/Home";
import Game from "./pages/Game";
import Auth from "./pages/Auth";
import Player from "./pages/Player";
import { auth, maybeConnectEmulators } from "./firebase";
import { useAuthUser } from "./lib/useAuth";
import { ensureUserProfile } from "./lib/users";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuthUser();
  if (loading) {
    return <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">Accesso in corso…</div>;
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

export default function App() {
  useEffect(() => {
    maybeConnectEmulators();
  }, []);

  const { user } = useAuthUser();
  const displayName = user?.displayName || user?.email || "Anonimo";

  useEffect(() => {
    if (!user) return;
    void ensureUserProfile(user);
  }, [user]);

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

          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span>Pedoni ↔ Pezzi+Re (a turni) • tempo reale via Firebase</span>
            <Link
              to="/"
              className="rounded-full bg-slate-900/10 px-3 py-1 text-xs font-semibold text-slate-700"
            >
              Home
            </Link>
            <Link
              to="/player"
              className="rounded-full bg-slate-900/10 px-3 py-1 text-xs font-semibold text-slate-700"
            >
              Profilo
            </Link>
            {user && (
              <button
                onClick={() => signOut(auth)}
                className="rounded-full bg-slate-900/10 px-3 py-1 text-xs font-semibold text-slate-700"
              >
                Esci ({displayName})
              </button>
            )}
          </div>
        </header>

        <main className="mt-6">
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <Home />
                </RequireAuth>
              }
            />
            <Route
              path="/player"
              element={
                <RequireAuth>
                  <Player />
                </RequireAuth>
              }
            />
            <Route
              path="/game/:gameId"
              element={
                <RequireAuth>
                  <Game />
                </RequireAuth>
              }
            />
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
