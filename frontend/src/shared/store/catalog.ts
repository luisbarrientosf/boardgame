import { create } from 'zustand';
import { api } from '../api/http';
import type { Card } from '../api/types';
import { CARDS_ES } from '../i18n/cards.es';
import { useSettings } from './settings';

interface CatalogState {
  cards: Record<string, Card>;
  list: Card[];
  loaded: boolean;
  load: () => Promise<void>;
  /** Re-fetch in the background (cards can change when the server is updated, e.g. a balance patch) */
  refresh: () => Promise<void>;
}

/** Cards as the server sends them (English names) */
let source: Card[] = [];

/** Name and flavor in the player's language; the rest of the card text is written from its stats. */
function localize(card: Card): Card {
  const es = useSettings.getState().lang === 'es' ? CARDS_ES[card.code] : undefined;
  return es ? { ...card, name: es[0], flavor: es[1] } : card;
}
const index = (list: Card[]) => ({ list, cards: Object.fromEntries(list.map((c) => [c.code, c])), loaded: true });

/**
 * The card catalog: fetched on start, then re-validated in the background on navigation and when the window
 * regains focus, so balance changes on the server show up without a hard reload (ETag keeps it cheap).
 */
export const useCatalog = create<CatalogState>((set, get) => ({
  cards: {},
  list: [],
  loaded: false,
  load: async () => {
    if (!get().loaded) await get().refresh();
  },
  refresh: async () => {
    source = await api.cards();
    set(index(source.map(localize)));
  },
}));

useSettings.subscribe((now, before) => {
  if (now.lang !== before.lang && source.length) useCatalog.setState(index(source.map(localize)));
});

/** English name of a card → its name in the current language, for texts written by the server. */
export const localCardName = (english: string): string => {
  const card = source.find((c) => c.name === english);
  return card ? localize(card).name : english;
};
