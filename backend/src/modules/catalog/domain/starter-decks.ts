import { landCodeFor } from './card-set.seed';

export interface DeckEntry {
  cardCode: string;
  quantity: number;
}
export interface StarterDeck {
  name: string;
  cards: DeckEntry[];
}

const entries = (list: Record<string, number>): DeckEntry[] =>
  Object.entries(list).map(([cardCode, quantity]) => ({ cardCode, quantity }));

/** Two 40-card starter decks, 17 lands each (≈42%), curve peaking at 2-3 mana. */
export const STARTER_DECKS: StarterDeck[] = [
  {
    name: 'Ember Wilds (R/G)',
    cards: entries({
      [landCodeFor('R')]: 9,
      [landCodeFor('G')]: 8,
      'EMB-01': 1, 'EMB-03': 2, 'EMB-04': 2, 'EMB-05': 1, 'EMB-06': 2, 'EMB-07': 2, 'EMB-08': 1,
      'WLD-01': 1, 'WLD-03': 2, 'WLD-04': 2, 'WLD-05': 1, 'WLD-06': 2, 'WLD-07': 2, 'WLD-08': 1, 'WLD-10': 1,
    }),
  },
  {
    name: 'Tidal Bastion (W/U)',
    cards: entries({
      [landCodeFor('W')]: 9,
      [landCodeFor('U')]: 8,
      'DAW-01': 1, 'DAW-03': 2, 'DAW-04': 2, 'DAW-05': 1, 'DAW-06': 2, 'DAW-07': 1, 'DAW-08': 2, 'DAW-09': 1,
      'TID-01': 1, 'TID-03': 2, 'TID-04': 2, 'TID-05': 1, 'TID-06': 2, 'TID-07': 1, 'TID-08': 1, 'TID-10': 1,
    }),
  },
];
