import { CardDefinition } from '../../catalog/domain/card';
import { DeckEntry } from '../../catalog/domain/starter-decks';

export const MIN_DECK_SIZE = 40;
export const MAX_DECK_SIZE = 100;
export const MAX_COPIES = 4;

export interface Deck {
  id: string;
  userId: string;
  name: string;
  cards: DeckEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export interface DeckValidation {
  valid: boolean;
  cardCount: number;
  landCount: number;
  issues: string[];
}

/** Pure domain rule set for a playable deck. */
export function validateDeck(
  cards: DeckEntry[],
  owned: Map<string, number>,
  lookup: (code: string) => CardDefinition | undefined,
): DeckValidation {
  const issues: string[] = [];
  let cardCount = 0;
  let landCount = 0;
  for (const { cardCode, quantity } of cards) {
    const card = lookup(cardCode);
    if (!card) {
      issues.push(`Unknown card ${cardCode}`);
      continue;
    }
    cardCount += quantity;
    if (card.type === 'land') {
      landCount += quantity;
      continue;
    }
    if (quantity > MAX_COPIES) issues.push(`Max ${MAX_COPIES} copies of ${card.name}`);
    if (quantity > (owned.get(cardCode) ?? 0)) issues.push(`You own only ${owned.get(cardCode) ?? 0} × ${card.name}`);
  }
  if (cardCount < MIN_DECK_SIZE) issues.push(`Deck needs at least ${MIN_DECK_SIZE} cards (has ${cardCount})`);
  if (cardCount > MAX_DECK_SIZE) issues.push(`Deck can have at most ${MAX_DECK_SIZE} cards`);
  return { valid: issues.length === 0, cardCount, landCount, issues };
}

/** Merge duplicates and drop zero quantities. */
export function normalizeEntries(cards: DeckEntry[]): DeckEntry[] {
  const merged = new Map<string, number>();
  for (const c of cards) merged.set(c.cardCode, (merged.get(c.cardCode) ?? 0) + c.quantity);
  return [...merged].filter(([, q]) => q > 0).map(([cardCode, quantity]) => ({ cardCode, quantity }));
}

export abstract class DeckRepository {
  abstract listByUser(userId: string): Promise<Deck[]>;
  abstract findById(id: string): Promise<Deck | null>;
  abstract create(data: Pick<Deck, 'userId' | 'name' | 'cards'>): Promise<Deck>;
  abstract update(id: string, data: Pick<Deck, 'name' | 'cards'>): Promise<Deck>;
  abstract delete(id: string): Promise<void>;
}

/** Remembers which gift decks (spec 008) each player already received. */
export abstract class DeckGiftRepository {
  /** Users that have not received this gift yet */
  abstract usersWithout(giftId: string): Promise<string[]>;
  /** Records the gift; false if it was already recorded (another instance got there first) */
  abstract record(userId: string, giftId: string): Promise<boolean>;
}
