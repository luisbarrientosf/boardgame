export class DiceFormulaDto {
  /** Flat damage/heal (0-11) */
  base: number;
  /** Number of dice (0-2); 0 means flat damage (spec 008) */
  count: number;
  /** Dice sides: 2, 4, 6 or 8 */
  sides: number;
}

export class UnitAbilityDto {
  /** heal | empower_attack | empower_move | draw | shield | mend | root | disarm */
  kind: string;
  dice: DiceFormulaDto;
  /** Mana cost notation, e.g. "1W" */
  cost: string;
  /** Targeted abilities (mend, root, disarm): max distance in steps */
  range?: number;
}

export class SynergyDto {
  /** lord (bonus to your other creatures of the tribe) | swarm (bonus to itself per other one, up to max) */
  kind: string;
  tribe: string;
  /** attack | guard */
  bonus: string;
  amount: number;
  max?: number;
}

export class DrawTriggerDto {
  /** deploy | kill | nexus_hit | death */
  on: string;
  amount: number;
}

export class AuraDto {
  /** attack | guard | heal | speed (allies) | weaken (enemies) */
  kind: string;
  amount: number;
  /** Steps (Manhattan distance) */
  radius: number;
}

export class WeaponStatsDto {
  attack?: number;
  hp?: number;
  range?: number;
  speed?: number;
  guard?: number;
  /** rush | ambush */
  keyword?: string;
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
  /** rush (may move the turn it enters) | ambush (may attack the turn it enters) */
  keywords?: string[];
  synergy?: SynergyDto;
  draw?: DrawTriggerDto;
}

export class TerrainAffinityDto {
  /** plains | forest | sand | river | mountain */
  type: string;
  /** attack (+1d4 attacks) | guard (-2 damage taken) | range (+1 range) while standing on it */
  perk: string;
}

export class SpellStatsDto {
  /** damage | destroy | heal | empower | haste | shield | draw | disarm | root | stun */
  effect: string;
  dice?: DiceFormulaDto;
  /** damage only: may also target the enemy Nexus */
  nexus?: boolean;
  /** draw only: number of cards */
  amount?: number;
}

export class CardDto {
  code: string;
  name: string;
  /** creature | land | spell | artifact | weapon */
  type: string;
  /** Color identity: W, U, B, R, G; empty for colorless cards */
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
  /** genesis | sakura | basic */
  set: string;
  /** Creatures only: creature type (spec 010) */
  tribe?: string;
  /** Creatures and artifacts: tactics board stats (specs 007, 010) */
  unit?: UnitStatsDto;
  /** Spells only (spec 008) */
  spell?: SpellStatsDto;
  /** Artifacts only (spec 010) */
  aura?: AuraDto;
  /** Weapons only (spec 010) */
  weapon?: WeaponStatsDto;
}
