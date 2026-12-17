export const COLORS = ['W', 'U', 'B', 'R', 'G'] as const;
export type Color = (typeof COLORS)[number];

export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';
export type CardType = 'creature' | 'land';

/** Mana cost: generic amount plus colored requirements, e.g. "2RR" => { generic: 2, colored: { R: 2 } }. */
export interface ManaCost {
  generic: number;
  colored: Partial<Record<Color, number>>;
}

export interface CardDefinition {
  code: string;
  name: string;
  type: CardType;
  colors: Color[];
  /** Compact notation: digits = generic, letters = colored pips. Empty for lands. */
  manaCost: string;
  manaValue: number;
  power: number;
  toughness: number;
  rarity: Rarity;
  /** Lands only: color of mana produced when tapped. */
  produces?: Color;
  flavor: string;
  /** Emoji used as placeholder art in the MVP. */
  art: string;
}

export function parseManaCost(notation: string): ManaCost {
  const cost: ManaCost = { generic: 0, colored: {} };
  const generic = notation.match(/^\d+/);
  if (generic) cost.generic = Number(generic[0]);
  for (const symbol of notation.replace(/^\d+/, '')) {
    if (!(COLORS as readonly string[]).includes(symbol)) throw new Error(`Invalid mana symbol "${symbol}"`);
    const color = symbol as Color;
    cost.colored[color] = (cost.colored[color] ?? 0) + 1;
  }
  return cost;
}

export function manaValueOf(notation: string): number {
  const cost = parseManaCost(notation);
  return cost.generic + Object.values(cost.colored).reduce((sum, n) => sum + (n ?? 0), 0);
}

export const isBasicLand = (card: CardDefinition) => card.type === 'land';
