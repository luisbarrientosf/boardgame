import { create } from 'zustand';
import { api } from '../api/http';
import type { Cosmetics } from '../api/types';

export const DEFAULT_COSMETICS: Cosmetics = { diceSkin: 'nexus', cardBack: 'classic' };

interface ProfileState {
  cosmetics: Cosmetics;
  refresh: () => Promise<void>;
  /** Shows the new look at once and saves it; goes back if the server refuses */
  choose: (change: Partial<Cosmetics>) => Promise<void>;
}

/** Dice and card back of the player who is signed in (spec 011). */
export const useProfile = create<ProfileState>((set, get) => ({
  cosmetics: DEFAULT_COSMETICS,
  refresh: async () => set({ cosmetics: await api.profile() }),
  choose: async (change) => {
    const before = get().cosmetics;
    set({ cosmetics: { ...before, ...change } });
    try {
      await api.updateProfile(change);
    } catch (error) {
      set({ cosmetics: before });
      throw error;
    }
  },
}));
