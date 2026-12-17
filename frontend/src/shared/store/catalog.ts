import { create } from 'zustand';
import { api } from '../api/http';
import type { Card } from '../api/types';

interface CatalogState {
  cards: Record<string, Card>;
  list: Card[];
  loaded: boolean;
  load: () => Promise<void>;
}

/** The card catalog is static per release: fetched once and cached for the session. */
export const useCatalog = create<CatalogState>((set, get) => ({
  cards: {},
  list: [],
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    const list = await api.cards();
    set({ list, cards: Object.fromEntries(list.map((c) => [c.code, c])), loaded: true });
  },
}));
