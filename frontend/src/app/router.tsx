import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AdminPage } from '../features/admin/AdminPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { CollectionPage } from '../features/collection/CollectionPage';
import { DeckEditorPage } from '../features/decks/DeckEditorPage';
import { DecksPage } from '../features/decks/DecksPage';
import { GamePage } from '../features/play/GamePage';
import { LobbyPage } from '../features/play/LobbyPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { PackOpeningPage } from '../features/store/PackOpeningPage';
import { StorePage } from '../features/store/StorePage';
import { Button } from '../shared/ui/primitives';
import { AppLayout, GuestOnly, RequireAdmin, RequireAuth } from './AppLayout';
import { t } from '../shared/i18n';

/** Last resort when a screen crashes: keep the player in the game's world and offer a way back. */
function CrashScreen() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <h1 className="text-metal font-display text-4xl font-extrabold">{t('This screen broke')}</h1>
        <p className="mb-6 mt-2 text-mist">{t('Your cards and matches are safe. Go back to the lobby and try again.')}</p>
        <Button onClick={() => window.location.assign('/')}>{t('Back to the lobby')}</Button>
      </div>
    </div>
  );
}

const routes: RouteObject[] = [
  {
    element: <GuestOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/play/:code', element: <GamePage /> },
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <LobbyPage /> },
          { path: '/decks', element: <DecksPage /> },
          { path: '/decks/new', element: <DeckEditorPage /> },
          { path: '/decks/:id', element: <DeckEditorPage /> },
          { path: '/cards', element: <CollectionPage /> },
          { path: '/profile', element: <ProfilePage /> },
          { path: '/store', element: <StorePage /> },
          { path: '/store/open/:packId', element: <PackOpeningPage /> },
          { element: <RequireAdmin />, children: [{ path: '/admin', element: <AdminPage /> }] },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter([{ errorElement: <CrashScreen />, children: routes }]);
