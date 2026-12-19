export const COLORS = ['W', 'U', 'B', 'R', 'G'] as const;
export type Color = (typeof COLORS)[number];

export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';
export type CardType = 'creature' | 'land' | 'spell';

/** Mana cost: generic amount plus colored requirements, e.g. "2RR" => { generic: 2, colored: { R: 2 } }. */
export interface ManaCost {
  generic: number;
  colored: Partial<Record<Color, number>>;
}

/** d2 (a coin: 1–2) is used for movement boosts; d4/d6/d8 for attacks and heals. */
export type DiceSides = 2 | 4 | 6 | 8;

/** Dice formula: base + count × d(sides). */
export interface DiceFormula {
  base: number;
  count: number;
  sides: DiceSides;
}

export type AbilityKind = 'heal' | 'empower_attack' | 'empower_move';

export interface UnitAbility {
  kind: AbilityKind;
  dice: DiceFormula;
  /** Mana cost notation, e.g. "1W" */
  cost: string;
}

/** Board terrain (spec 008). */
export const TERRAINS = ['plains', 'forest', 'sand', 'river', 'mountain'] as const;
export type TerrainType = (typeof TERRAINS)[number];

/** A creature at home in a terrain: pays 1 to enter it and gets the perk while standing on it. */
export interface TerrainAffinity {
  type: TerrainType;
  perk: 'attack' | 'guard' | 'range';
}

export type SpellEffect = 'damage' | 'destroy' | 'heal' | 'empower' | 'haste' | 'shield';

/** Spell cards (spec 008). Target: enemy unit for damage/destroy (or the enemy Nexus when `nexus`), your unit otherwise. */
export interface SpellStats {
  effect: SpellEffect;
  dice?: DiceFormula;
  /** damage only: may also hit the enemy Nexus */
  nexus?: boolean;
}

/** Board stats of a creature token (spec 007). */
export interface UnitStats {
  hp: number;
  /** Feet, D&D style: 1 square = 5 ft */
  speed: number;
  /** Max attack distance in squares (1 = melee). Default shape is a diamond (spec 008). */
  range: number;
  /** Attack pattern: diamond (default), straight lines only, or diagonals only */
  attackShape?: 'line' | 'diagonal';
  /** Minimum distance (2 = cannot hit adjacent squares). Default 1. */
  minRange?: number;
  attack: DiceFormula;
  ability?: UnitAbility;
  terrain?: TerrainAffinity;
}

export const FEET_PER_SQUARE = 5;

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
  /** Creatures only: token stats on the tactics board. */
  unit?: UnitStats;
  /** Spells only (spec 008) */
  spell?: SpellStats;
}

/** "2+1d6", or just "4" for flat damage (count 0, spec 008). */
export function formatDice(d: DiceFormula): string {
  if (!d.count) return String(d.base);
  return `${d.base ? `${d.base}+` : ''}${d.count}d${d.sides}`;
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
