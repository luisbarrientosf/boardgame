import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '../api/types';

interface AuthState {
  token: string | null;
  user: User | null;
  setSession: (token: string, user: User) => void;
  /** Fresh account data for the current session */
  setUser: (user: User) => void;
  logout: () => void;
}

// MVP: token in localStorage. See docs/security.md for the planned move to httpOnly refresh cookies.
export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setSession: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
    }),
    { name: 'arcane-auth' },
  ),
);
