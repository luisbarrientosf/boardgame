import { createBrowserRouter, Navigate } from 'react-router';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { CollectionPage } from '../features/collection/CollectionPage';
import { DeckEditorPage } from '../features/decks/DeckEditorPage';
import { DecksPage } from '../features/decks/DecksPage';
import { GamePage } from '../features/play/GamePage';
import { LobbyPage } from '../features/play/LobbyPage';
import { PackOpeningPage } from '../features/store/PackOpeningPage';
import { StorePage } from '../features/store/StorePage';
import { AppLayout, GuestOnly, RequireAuth } from './AppLayout';

export const router = createBrowserRouter([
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
          { path: '/store', element: <StorePage /> },
          { path: '/store/open/:packId', element: <PackOpeningPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
