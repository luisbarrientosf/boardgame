import { SoundButton } from '../shared/ui/SoundButton';
import { BookOpen, Gem, Layers, LogOut, ShieldCheck, Swords, UserRound } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { disconnectSocket } from '../shared/api/socket';
import { useAuth } from '../shared/store/auth';
import { useCatalog } from '../shared/store/catalog';
import { useProfile } from '../shared/store/profile';
import { useWallet } from '../shared/store/wallet';
import { uiArt } from '../shared/ui/art';
import { Coins, Spinner } from '../shared/ui/primitives';
import { Logo, Scene } from '../shared/ui/Scene';
import { api } from '../shared/api/http';
import { t } from '../shared/i18n';
import { SettingsButton } from '../shared/ui/SettingsPanel';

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
  if (error) return <div className="grid min-h-screen place-items-center text-foe">{t('Cannot reach the server. Is the backend running?')}</div>;
  if (!loaded) return <div className="grid min-h-screen place-items-center"><Spinner label={t('Shuffling the cards…')} /></div>;
  return <Outlet />;
}

/** Hides the admin screens; the server checks the account on every request. */
export function RequireAdmin() {
  const isAdmin = useAuth((s) => s.user?.isAdmin);
  // A session stored before the panel existed does not know yet: AppLayout is asking the server
  if (isAdmin === undefined) return <Spinner />;
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

export function GuestOnly() {
  const token = useAuth((s) => s.token);
  return token ? <Navigate to="/" replace /> : <Outlet />;
}

const LINKS = [
  { to: '/', label: 'Play', Icon: Swords },
  { to: '/decks', label: 'Decks', Icon: Layers },
  { to: '/cards', label: 'Collection', Icon: BookOpen },
  { to: '/store', label: 'Store', Icon: Gem },
  { to: '/profile', label: 'Profile', Icon: UserRound },
];
const ADMIN_LINK = { to: '/admin', label: 'Admin', Icon: ShieldCheck };

export function AppLayout() {
  const { user, setUser, logout } = useAuth();
  const { coins, refresh } = useWallet();
  const { pathname } = useLocation();
  useEffect(() => {
    refresh().catch(() => undefined);
    useProfile.getState().refresh().catch(() => undefined);
  }, [refresh]);
  // The stored session may be older than a change in the account (admin rights)
  useEffect(() => {
    api.me().then(setUser).catch(() => undefined);
  }, [setUser]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="isolate min-h-dvh pb-20 md:pb-0">
      <Scene src={uiArt(pathname.startsWith('/store') ? 'bg-store' : 'bg-hall')} dim={0.4} />
      <header className="sticky top-0 z-30 bg-[linear-gradient(180deg,rgb(16_20_36/0.97),rgb(8_10_20/0.94))] shadow-[0_1px_0_rgb(236_200_119/0.55),0_3px_0_#05070e,0_4px_0_rgb(156_116_51/0.4),0_18px_30px_-12px_rgb(0_0_0/0.9)]">
        <nav className="mx-auto flex h-16 max-w-[88rem] items-center gap-3 px-3 sm:px-5" aria-label={t('Main')}>
          <NavLink to="/" className="mr-auto md:mr-6" aria-label={t('Arcane Clash, home')}>
            <Logo className="text-[1.05rem] sm:text-[1.45rem]" />
          </NavLink>
          <div className="fixed inset-x-0 bottom-0 z-30 flex h-16 justify-around border-t border-gold-deep/60 bg-[#0a0d19] md:static md:h-full md:justify-start md:border-0 md:bg-transparent">
            {(user?.isAdmin ? [...LINKS, ADMIN_LINK] : LINKS).map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `relative flex flex-1 flex-col items-center justify-center gap-0.5 px-1 font-display text-xs font-bold transition-colors md:flex-none md:flex-row md:gap-2 md:px-2.5 md:text-[0.88rem] lg:px-4 lg:text-[0.95rem] ${isActive ? 'text-gold' : 'text-mist hover:text-parchment'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="h-[1.2em] w-[1.2em]" strokeWidth={2.2} aria-hidden />
                    {t(label)}
                    {isActive && (
                      <motion.span layoutId="nav-mark" className="absolute inset-x-1 bottom-0 hidden h-12 bg-[radial-gradient(ellipse_at_50%_100%,rgb(236_200_119/0.34),transparent_70%)] md:block" transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
                        <span className="absolute bottom-[-4px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-gold shadow-[0_0_12px_#ecc877]" />
                      </motion.span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
          <div className="flex items-center gap-1 sm:gap-3 md:ml-auto">
            <Coins amount={coins} />
            <span className="hidden font-bold xl:inline">{user?.username}</span>
            {/* On phones the volume is in the settings */}
            <span className="max-sm:hidden">
              <SoundButton />
            </span>
            <SettingsButton />
            <button
              onClick={() => {
                disconnectSocket();
                logout();
              }}
              title={t('Log out')}
              aria-label={t('Log out')}
              className="grid h-9 w-9 place-items-center rounded-md text-mist transition hover:bg-white/10 hover:text-parchment"
            >
              <LogOut className="h-[1.1rem] w-[1.1rem]" aria-hidden />
            </button>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-[88rem] px-5 py-8">
        <Outlet />
      </main>
    </div>
  );
}
