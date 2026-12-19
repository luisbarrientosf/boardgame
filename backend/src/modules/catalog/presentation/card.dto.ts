export class DiceFormulaDto {
  /** Flat damage/heal (0-11) */
  base: number;
  /** Number of dice (0-2); 0 means flat damage (spec 008) */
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
  /** Max attack distance in squares (1 = melee); diamond pattern unless attackShape says otherwise */
  range: number;
  /** line (straight lines only) | diagonal (diagonals only); absent = diamond */
  attackShape?: string;
  /** Minimum attack distance (2 = cannot hit adjacent squares) */
  minRange?: number;
  attack: DiceFormulaDto;
  ability?: UnitAbilityDto;
  terrain?: TerrainAffinityDto;
}

export class TerrainAffinityDto {
  /** plains | forest | sand | river | mountain */
  type: string;
  /** attack (+1d4 attacks) | guard (-2 damage taken) | range (+1 range) while standing on it */
  perk: string;
}

export class SpellStatsDto {
  /** damage | destroy | heal | empower | haste | shield */
  effect: string;
  dice?: DiceFormulaDto;
  /** damage only: may also target the enemy Nexus */
  nexus?: boolean;
}

export class CardDto {
  code: string;
  name: string;
  /** creature | land | spell */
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
  /** Spells only (spec 008) */
  spell?: SpellStatsDto;
}
