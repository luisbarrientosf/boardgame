import { localCardName } from '../store/catalog';
import { t, type Params } from './index';

/** Server messages with values inside: how to read them, and the text (same words) that `es.ts` translates. */
const PATTERNS: [RegExp, string][] = [
  [/^(?<card>.+) has no ability$/, '{card} has no ability'],
  [/^(?<card>.+) is already at full HP$/, '{card} is already at full HP'],
  [/^(?<card>.+) is disarmed and cannot attack$/, '{card} is disarmed and cannot attack'],
  [/^(?<card>.+) is rooted and cannot move$/, '{card} is rooted and cannot move'],
  [/^(?<card>.+) was just deployed and cannot attack yet$/, '{card} was just deployed and cannot attack yet'],
  [/^(?<card>.+) was just deployed and cannot move yet$/, '{card} was just deployed and cannot move yet'],
  [/^(?<card>.+) already attacked this turn$/, '{card} already attacked this turn'],
  [/^(?<card>.+) cannot target that square$/, '{card} cannot target that square'],
  [/^(?<card>.+) cannot reach that square \((?<n>\d+) squares left\)$/, '{card} cannot reach that square ({n} squares left)'],
  [/^Not enough mana for (?<card>.+) \((?<cost>[^)]*)\)$/, 'Not enough mana for {card} ({cost})'],
  [/^Max (?<n>\d+) copies of (?<card>.+)$/, 'Max {n} copies of {card}'],
  [/^You own only (?<n>\d+) × (?<card>.+)$/, 'You own only {n} × {card}'],
  [/^Deck needs at least (?<n>\d+) cards \(has (?<m>\d+)\)$/, 'Deck needs at least {n} cards (has {m})'],
  [/^Deck can have at most (?<n>\d+) cards$/, 'Deck can have at most {n} cards'],
  [/^Max (?<n>\d+) decks$/, 'Max {n} decks'],
  [/^Card (?<code>\S+) not found$/, 'Card {code} not found'],
  [/^Unknown card (?<code>\S+)$/, 'Unknown card {code}'],
  [/^Pack type (?<id>\S+) not found$/, 'Pack type {id} not found'],
];

/** The server speaks English: puts its messages in the player's language. Unknown ones are shown as they come. */
export function translateError(message: string): string {
  const deck = /^Deck is not valid: (.+)$/.exec(message);
  if (deck) return t('Deck is not valid: {issues}', { issues: deck[1].split('; ').map(translateError).join('; ') });
  for (const [pattern, text] of PATTERNS) {
    const groups = pattern.exec(message)?.groups;
    if (!groups) continue;
    const params: Params = { ...groups };
    if (groups.card) params.card = localCardName(groups.card);
    return t(text, params);
  }
  return t(message);
}
