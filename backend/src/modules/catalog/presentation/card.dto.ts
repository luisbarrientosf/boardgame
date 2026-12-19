export class DiceFormulaDto {
  /** Flat damage/heal (0-8) */
  base: number;
  /** Number of dice (1-2) */
  count: number;
  /** Dice sides: 2, 4, 6 or 8 */
  sides: number;
}

export class UnitAbilityDto {
  /** heal | empower_attack | empower_move */
  kind: string;
  dice: DiceFormulaDto;
  /** Mana cost notation, e.g. "1W" */
  cost: string;
}

export class UnitStatsDto {
  hp: number;
  /** Feet (D&D style), 1 square = 5 ft */
  speed: number;
  /** 1 = melee, 2-3 = ranged (straight lines) */
  range: number;
  attack: DiceFormulaDto;
  ability?: UnitAbilityDto;
}

export class CardDto {
  code: string;
  name: string;
  /** creature | land */
  type: string;
  /** Color identity: W, U, B, R, G */
  colors: string[];
  /** Compact notation, e.g. "2RR" (2 generic + 2 red) */
  manaCost: string;
  manaValue: number;
  power: number;
  toughness: number;
  /** common | uncommon | rare | mythic */
  rarity: string;
  /** Lands only: color of mana produced */
  produces?: string;
  flavor: string;
  art: string;
  /** Creatures only: tactics board stats (spec 007) */
  unit?: UnitStatsDto;
}
