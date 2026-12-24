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

/** 40-card decks built around spells and terrain affinity: 17 lands, 16 creatures, 7 spells each. */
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
  // Second wave (Dec 19, luis asked for more decks): the color pairs not covered yet.
  {
    id: 'wave2-twilight-order',
    name: 'Twilight Order (W/B)',
    cards: entries({
      [landCodeFor('W')]: 9,
      [landCodeFor('B')]: 8,
      'DAW-01': 2, 'DAW-04': 2, 'DAW-05': 2, 'DAW-06': 1, 'DAW-10': 1,
      'DSK-01': 2, 'DSK-03': 2, 'DSK-07': 2, 'DSK-09': 1, 'DSK-11': 1,
      'DAW-S01': 2, 'DAW-S03': 1, 'DAW-S04': 1, 'DSK-S02': 2, 'DSK-S04': 1,
    }),
  },
  {
    id: 'wave2-abyssal-tides',
    name: 'Abyssal Tides (U/B)',
    cards: entries({
      [landCodeFor('U')]: 9,
      [landCodeFor('B')]: 8,
      'TID-04': 2, 'TID-05': 2, 'TID-06': 2, 'TID-09': 1, 'TID-11': 1, 'TID-12': 1,
      'DSK-02': 2, 'DSK-06': 2, 'DSK-12': 1, 'DSK-13': 2,
      'TID-S03': 2, 'TID-S04': 1, 'TID-S01': 1, 'DSK-S01': 1, 'DSK-S03': 1, 'DSK-S04': 1,
    }),
  },
  {
    id: 'wave2-grove-wardens',
    name: 'Grove Wardens (G/W)',
    cards: entries({
      [landCodeFor('G')]: 9,
      [landCodeFor('W')]: 8,
      'WLD-01': 2, 'WLD-02': 2, 'WLD-04': 2, 'WLD-07': 2, 'WLD-09': 1, 'WLD-12': 1,
      'DAW-03': 2, 'DAW-11': 1, 'DAW-12': 1, 'DAW-13': 2,
      'WLD-S01': 2, 'WLD-S02': 1, 'WLD-S03': 1, 'WLD-S05': 1, 'DAW-S01': 1, 'DAW-S02': 1,
    }),
  },
  {
    id: 'wave2-storm-forge',
    name: 'Storm Forge (U/R)',
    cards: entries({
      [landCodeFor('R')]: 9,
      [landCodeFor('U')]: 8,
      'EMB-01': 2, 'EMB-02': 2, 'EMB-03': 2, 'EMB-06': 2, 'EMB-09': 1, 'EMB-12': 1,
      'TID-01': 2, 'TID-09': 1, 'TID-11': 1, 'TID-13': 2,
      'EMB-S01': 2, 'EMB-S02': 1, 'EMB-S04': 1, 'TID-S02': 1, 'TID-S03': 2,
    }),
  },
  {
    id: 'wave2-rotwood-swarm',
    name: 'Rotwood Swarm (B/G)',
    cards: entries({
      [landCodeFor('G')]: 9,
      [landCodeFor('B')]: 8,
      'WLD-03': 2, 'WLD-06': 1, 'WLD-08': 2, 'WLD-11': 1, 'WLD-13': 2,
      'DSK-01': 2, 'DSK-04': 2, 'DSK-08': 2, 'DSK-10': 1, 'DSK-12': 1,
      'WLD-S02': 2, 'WLD-S04': 1, 'WLD-S05': 1, 'DSK-S01': 1, 'DSK-S02': 1, 'DSK-S04': 1,
    }),
  },
  // Sakura Chronicles (spec 010)
  {
    id: 'sakura-rising-blades',
    name: 'Rising Blades (W/R)',
    cards: entries({
      [landCodeFor('W')]: 9,
      [landCodeFor('R')]: 7,
      'SKR-W01': 2, 'SKR-W02': 2, 'SKR-W03': 3, 'SKR-W04': 1, 'SKR-R02': 3, 'SKR-R04': 1, 'SKR-C04': 2,
      'SKR-S01': 1, 'SKR-S05': 1, 'EMB-S01': 1, 'DAW-S01': 1,
      'SKR-A01': 1, 'SKR-A02': 1, 'SKR-E01': 2, 'SKR-E02': 1, 'SKR-E06': 1,
    }),
  },
  {
    id: 'sakura-moonlit-ninjas',
    name: 'Moonlit Ninjas (U/B)',
    cards: entries({
      [landCodeFor('B')]: 8,
      [landCodeFor('U')]: 8,
      'SKR-B01': 3, 'SKR-U01': 3, 'SKR-B04': 2, 'SKR-B05': 1, 'SKR-U02': 2, 'SKR-B02': 1, 'SKR-U03': 1,
      'SKR-S02': 1, 'SKR-S03': 2, 'SKR-S04': 2, 'DSK-S02': 1,
      'SKR-A04': 1, 'SKR-A05': 1, 'SKR-E03': 2, 'SKR-E05': 1,
    }),
  },
  {
    id: 'sakura-neon-forest',
    name: 'Neon Forest (G/R)',
    cards: entries({
      [landCodeFor('G')]: 9,
      [landCodeFor('R')]: 7,
      'SKR-G01': 2, 'SKR-G02': 2, 'SKR-G03': 2, 'SKR-G04': 2, 'SKR-G05': 1, 'SKR-R03': 1, 'SKR-R05': 2,
      'SKR-C01': 2, 'SKR-C02': 2, 'SKR-C03': 1,
      'SKR-S06': 2, 'EMB-S01': 1, 'WLD-S03': 1,
      'SKR-A03': 1, 'SKR-A06': 1, 'SKR-E04': 1,
    }),
  },
];
