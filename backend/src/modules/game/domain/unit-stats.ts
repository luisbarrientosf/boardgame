import { Keyword, UnitStats } from '../../catalog/domain/card';
import { effectiveRange, manhattan, terrainAt } from './board-geometry';
import type { CardLookup } from './game-engine';
import { CardInstance, GameState, PlayerState } from './game-state';

/** One reason why a unit's numbers differ from its card (shown on its tooltip). */
export interface StatSource {
  /** Card that gives it */
  code: string;
  kind: 'weapon' | 'aura' | 'synergy';
  bonus: 'attack' | 'guard' | 'hp' | 'range' | 'speed';
  amount: number;
}

/** What a unit is really worth right now: card + weapon + auras + synergies + terrain (spec 010). */
export interface LiveStats {
  maxHp: number;
  /** Flat damage added to its attack (may be negative) */
  attack: number;
  /** Damage it ignores from each hit */
  guard: number;
  /** Max attack distance */
  range: number;
  /** Squares per turn */
  speed: number;
  perk: 'attack' | 'guard' | 'range' | null;
  keywords: Keyword[];
  sources: StatSource[];
}

const TERRAIN_GUARD = 2;

/** Pure: reads the state, never changes it. */
export function liveStats(state: GameState, card: CardLookup, owner: PlayerState, unit: CardInstance): LiveStats {
  const def = card(unit.code);
  const stats = def.unit as UnitStats;
  const home = stats.terrain;
  const perk = home && unit.pos && terrainAt(state.terrain, unit.pos) === home.type ? home.perk : null;
  const sources: StatSource[] = [];
  const keywords = new Set<Keyword>(stats.keywords ?? []);
  const add = (code: string, kind: StatSource['kind'], bonus: StatSource['bonus'], amount?: number) => {
    if (amount) sources.push({ code, kind, bonus, amount });
  };

  if (def.type === 'creature' && unit.pos) {
    const weapon = unit.weapon && card(unit.weapon.code).weapon;
    if (weapon) {
      for (const bonus of ['attack', 'guard', 'hp', 'range', 'speed'] as const) add(unit.weapon!.code, 'weapon', bonus, weapon[bonus]);
      if (weapon.keyword) keywords.add(weapon.keyword);
    }
    const allies = owner.battlefield.filter((c) => c.pos && c.iid !== unit.iid);
    for (const ally of allies) {
      const other = card(ally.code);
      const lord = other.unit?.synergy;
      if (lord?.kind === 'lord' && lord.tribe === def.tribe) add(other.code, 'synergy', lord.bonus, lord.amount);
      const aura = other.aura;
      if (aura && aura.kind !== 'heal' && aura.kind !== 'weaken' && manhattan(ally.pos!, unit.pos) <= aura.radius) add(other.code, 'aura', aura.kind, aura.amount);
    }
    const swarm = stats.synergy;
    if (swarm?.kind === 'swarm') {
      const count = allies.filter((a) => card(a.code).tribe === swarm.tribe).length;
      add(def.code, 'synergy', swarm.bonus, Math.min(swarm.max ?? Infinity, count * swarm.amount));
    }
    for (const foe of state.players.find((p) => p.id !== owner.id)!.battlefield) {
      const aura = foe.pos && card(foe.code).aura;
      if (aura && aura.kind === 'weaken' && manhattan(foe.pos!, unit.pos) <= aura.radius) add(foe.code, 'aura', 'attack', -aura.amount);
    }
  }

  const sum = (bonus: StatSource['bonus']) => sources.filter((s) => s.bonus === bonus).reduce((n, s) => n + s.amount, 0);
  return {
    maxHp: stats.hp + sum('hp'),
    attack: sum('attack'),
    guard: sum('guard') + (perk === 'guard' ? TERRAIN_GUARD : 0),
    range: stats.range ? effectiveRange(stats.range + sum('range'), perk === 'range') : 0,
    speed: Math.floor(stats.speed / 5) + (stats.speed ? sum('speed') : 0),
    perk,
    keywords: [...keywords],
    sources,
  };
}
