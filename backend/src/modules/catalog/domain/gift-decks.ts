import { landCodeFor } from './card-set.seed';
import { DeckEntry } from './starter-decks';

/** A ready-made deck given once to every player, with the cards it needs (spec 008). */
export interface GiftDeck {
  /** Stable id: a player gets each gift at most once, even if they delete the deck */
  id: string;
  name: string;
  cards: DeckEntry[];
}

const entries = (list: Record<string, number>): DeckEntry[] => Object.entries(list).map(([cardCode, quantity]) => ({ cardCode, quantity }));

/** Three 40-card decks built around spells and terrain affinity: 17 lands, 16 creatures, 7 spells. */
export const GIFT_DECKS: GiftDeck[] = [
  {
    id: 'spells-terrain-1',
    name: 'Spellfire Peaks (R/W)',
    cards: entries({
      [landCodeFor('R')]: 9,
      [landCodeFor('W')]: 8,
      'DAW-02': 2, 'DAW-13': 2, 'DAW-07': 1, 'DAW-08': 2, 'DAW-09': 1,
      'EMB-13': 2, 'EMB-05': 2, 'EMB-07': 2, 'EMB-11': 1, 'EMB-04': 1,
      'EMB-S01': 2, 'EMB-S02': 1, 'EMB-S04': 1, 'DAW-S01': 1, 'DAW-S02': 1, 'DAW-S03': 1,
    }),
  },
  {
    id: 'spells-terrain-2',
    name: 'Deepwood Rivers (G/U)',
    cards: entries({
      [landCodeFor('G')]: 9,
      [landCodeFor('U')]: 8,
      'WLD-03': 2, 'WLD-13': 2, 'WLD-05': 2, 'WLD-06': 2, 'WLD-10': 1, 'WLD-11': 1,
      'TID-01': 1, 'TID-13': 2, 'TID-07': 2, 'TID-08': 1,
      'WLD-S01': 1, 'WLD-S02': 2, 'WLD-S03': 1, 'WLD-S04': 1, 'TID-S01': 1, 'TID-S03': 1,
    }),
  },
  {
    id: 'spells-terrain-3',
    name: 'Shadow Sands (B/R)',
    cards: entries({
      [landCodeFor('B')]: 9,
      [landCodeFor('R')]: 8,
      'DSK-13': 2, 'DSK-04': 2, 'DSK-06': 2, 'DSK-03': 2, 'DSK-05': 1, 'DSK-08': 1, 'DSK-10': 1,
      'EMB-05': 2, 'EMB-13': 1, 'EMB-07': 2,
      'DSK-S01': 1, 'DSK-S02': 2, 'DSK-S03': 1, 'DSK-S04': 1, 'EMB-S01': 1, 'EMB-S03': 1,
    }),
  },
];
