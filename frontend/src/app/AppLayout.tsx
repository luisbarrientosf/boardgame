import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { disconnectSocket } from '../shared/api/socket';
import { useAuth } from '../shared/store/auth';
import { useCatalog } from '../shared/store/catalog';
import { useWallet } from '../shared/store/wallet';
import { Coins, Spinner } from '../shared/ui/primitives';

export function RequireAuth() {
  const token = useAuth((s) => s.token);
  const location = useLocation();
  const { loaded, load } = useCatalog();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (token) load().catch(() => setError(true));
  }, [token, load]);
  // Keep card data fresh after server updates (balance changes) without a hard reload
  useEffect(() => {
    if (token && useCatalog.getState().loaded) useCatalog.getState().refresh().catch(() => undefined);
  }, [token, location.pathname]);
  useEffect(() => {
    const onFocus = () => {
      if (useCatalog.getState().loaded) useCatalog.getState().refresh().catch(() => undefined);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (error) return <div className="grid min-h-screen place-items-center text-red-400">Cannot reach the server. Is the backend running?</div>;
  if (!loaded) return <div className="grid min-h-screen place-items-center"><Spinner label="Shuffling the cards…" /></div>;
  return <Outlet />;
}

export function GuestOnly() {
  const token = useAuth((s) => s.token);
  return token ? <Navigate to="/" replace /> : <Outlet />;
}

const LINKS = [
  { to: '/', label: 'Play', icon: '⚔️' },
  { to: '/decks', label: 'My Decks', icon: '🂠' },
  { to: '/cards', label: 'My Cards', icon: '📜' },
  { to: '/store', label: 'Store', icon: '🛒' },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { coins, refresh } = useWallet();
  useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-edge bg-night/80 backdrop-blur">
        <nav className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3">
          <NavLink to="/" className="mr-4 font-display text-xl font-extrabold tracking-widest text-gold">
            ARCANE<span className="text-violet-400">CLASH</span>
          </NavLink>
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm font-medium transition ${isActive ? 'bg-amber-400/15 text-amber-300' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'}`
              }
            >
              <span className="mr-1.5" aria-hidden>{l.icon}</span>
              <span className="hidden sm:inline">{l.label}</span>
            </NavLink>
          ))}
          <div className="ml-auto flex items-center gap-3">
            <Coins amount={coins} />
            <span className="hidden text-sm text-slate-400 md:inline">{user?.username}</span>
            <button
              onClick={() => {
                disconnectSocket();
                logout();
              }}
              className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:text-slate-200"
            >
              Log out
            </button>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
