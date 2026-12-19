import { create } from 'zustand';
import { api } from '../api/http';
import type { Card } from '../api/types';

interface CatalogState {
  cards: Record<string, Card>;
  list: Card[];
  loaded: boolean;
  load: () => Promise<void>;
  /** Re-fetch in the background (cards can change when the server is updated, e.g. a balance patch) */
  refresh: () => Promise<void>;
}

/**
 * The card catalog: fetched on start, then re-validated in the background on navigation and when the window
 * regains focus, so balance changes on the server show up without a hard reload (ETag keeps it cheap).
 */
export const useCatalog = create<CatalogState>((set, get) => ({
  cards: {},
  list: [],
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const list = await api.cards();
    set({ list, cards: Object.fromEntries(list.map((c) => [c.code, c])), loaded: true });
  },
  refresh: async () => {
    const list = await api.cards();
    set({ list, cards: Object.fromEntries(list.map((c) => [c.code, c])), loaded: true });
  },
}));
