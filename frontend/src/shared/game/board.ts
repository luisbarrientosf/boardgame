/**
 * Pure board geometry for the 9×9 tactics board (specs 007, 008).
 * Mirror of backend/src/modules/game/domain/board-geometry.ts — keep both in sync.
 */
import type { Card, CardInstance, DiceFormula, GameView, SpellStats, Terrain, TerrainPerk } from '../api/types';

export interface Sq {
  x: number;
  y: number;
}

export interface BoardPiece {
  pos: Sq;
  owner: string;
  nexus?: boolean;
}

export const SIZE = 9;
export const FEET_PER_SQUARE = 5;
export const key = (s: Sq) => `${s.x},${s.y}`;
export const inBounds = (s: Sq) => s.x >= 0 && s.y >= 0 && s.x < SIZE && s.y < SIZE;
export const chebyshev = (a: Sq, b: Sq) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const sameSq = (a: Sq, b: Sq) => a.x === b.x && a.y === b.y;

export const manhattan = (a: Sq, b: Sq) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Movement is orthogonal only (spec 008): reach is a diamond. */
const DIRS: Sq[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function isDeploySquare(homeRow: number, s: Sq, depth = 2): boolean {
  return inBounds(s) && Math.abs(s.y - homeRow) < depth;
}

// ---------------------------------------------------------------- terrain (spec 008)

export type TerrainMap = Terrain[][] | null | undefined;
export const TERRAIN_COST: Record<Terrain, number> = { plains: 1, forest: 2, sand: 2, river: 2, mountain: 3 };
export const terrainAt = (map: TerrainMap, s: Sq): Terrain => map?.[s.y]?.[s.x] ?? 'plains';
export const stepCost = (map: TerrainMap, s: Sq, home?: Terrain) => {
  const t = terrainAt(map, s);
  return t === home ? 1 : TERRAIN_COST[t];
};

export const TERRAIN_META: Record<Terrain, { label: string; icon: string; /** 2D tile classes (dark / light checker) */ tile: [string, string]; /** 3D tile colors */ hex: [string, string] }> = {
  plains: { label: 'Plains', icon: '🌾', tile: ['bg-neutral-900/40', 'bg-neutral-800/40'], hex: ['#1b1d1a', '#232620'] },
  forest: { label: 'Forest', icon: '🌲', tile: ['bg-emerald-950/80', 'bg-emerald-900/50'], hex: ['#0f2a19', '#14341f'] },
  sand: { label: 'Sand', icon: '🏜️', tile: ['bg-amber-900/45', 'bg-amber-800/40'], hex: ['#4a3518', '#56401e'] },
  river: { label: 'River', icon: '🌊', tile: ['bg-sky-900/70', 'bg-sky-800/55'], hex: ['#123a5c', '#164468'] },
  mountain: { label: 'Mountain', icon: '⛰️', tile: ['bg-stone-700/70', 'bg-stone-600/60'], hex: ['#47423d', '#524c46'] },
};

export const PERK_LABEL: Record<TerrainPerk, string> = { attack: '+1d4 attack', guard: '−2 damage taken', range: '+1 range' };

/**
 * Squares a unit can reach and their movement cost (mirror of the engine): 4 directions, each step costs the terrain
 * entered (1 for its home terrain); allies can be passed through; first step always allowed while it has movement.
 */
export function reachable(from: Sq, owner: string, moves: number, pieces: BoardPiece[], terrain?: TerrainMap, home?: Terrain): Map<string, number> {
  const occupied = new Map(pieces.map((p) => [key(p.pos), p]));
  const best = new Map<string, number>([[key(from), 0]]);
  const result = new Map<string, number>();
  if (moves <= 0) return result;
  const queue: { s: Sq; cost: number }[] = [{ s: from, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const { s, cost } = queue.shift()!;
    if (cost > (best.get(key(s)) ?? Infinity)) continue;
    for (const d of DIRS) {
      const n = { x: s.x + d.x, y: s.y + d.y };
      if (!inBounds(n)) continue;
      const k = key(n);
      const piece = occupied.get(k);
      if (piece && (piece.nexus || piece.owner !== owner)) continue;
      const c = cost + stepCost(terrain, n, home);
      if (c > moves || c >= (best.get(k) ?? Infinity)) continue;
      best.set(k, c);
      queue.push({ s: n, cost: c });
      if (!piece) result.set(k, c);
    }
  }
  for (const d of DIRS) {
    const n = { x: from.x + d.x, y: from.y + d.y };
    const k = key(n);
    if (inBounds(n) && !occupied.has(k) && !result.has(k)) result.set(k, moves);
  }
  return result;
}

/** The unit's terrain perk when it stands on its home terrain. */
export function perkOf(game: GameView, card: Card, unit: CardInstance): TerrainPerk | null {
  const home = card.unit?.terrain;
  if (!home || !unit.pos) return null;
  return terrainAt(game.terrain, unit.pos) === home.type ? home.perk : null;
}

export interface AttackReach {
  range: number;
  shape?: 'diamond' | 'line' | 'diagonal';
  min?: number;
}

/** Attack reach of a unit where it stands (the `range` terrain perk adds 1 to ranged units). */
export function reachOf(game: GameView, card: Card, unit: CardInstance): AttackReach {
  const u = card.unit;
  const range = u?.range ?? 1;
  return { range: range > 1 && perkOf(game, card, unit) === 'range' ? range + 1 : range, shape: u?.attackShape, min: u?.minRange };
}

/** Human description of a unit's attack reach, e.g. "Diamond, 2–3 squares (not adjacent)". */
export function reachText(u: { range: number; attackShape?: 'line' | 'diagonal'; minRange?: number }, bonus = 0): string {
  const max = u.range + bonus;
  const min = u.minRange ?? 1;
  if (max === 1) return u.attackShape === 'diagonal' ? 'Melee: the 4 diagonal squares only' : 'Melee: the 4 adjacent squares (no diagonals)';
  const dist = min > 1 ? `${min}–${max} squares` : max === 1 ? 'adjacent' : `up to ${max} squares`;
  const shape = u.attackShape === 'line' ? 'straight lines only' : u.attackShape === 'diagonal' ? 'diagonals only' : 'any direction (diamond)';
  return `${max === 1 ? 'Melee' : 'Ranged'}: ${dist}, ${shape}${min > 1 ? ', not adjacent' : ''}`;
}

/** Short badge: 🏹3, 🏹3╋ (lines), 🏹2✕ (diagonals), 🏹2-3 (min range). Melee without a special shape: empty. */
export function reachBadge(u: { range: number; attackShape?: 'line' | 'diagonal'; minRange?: number }, bonus = 0): string {
  const max = u.range + bonus;
  const shape = u.attackShape === 'line' ? '╋' : u.attackShape === 'diagonal' ? '✕' : '';
  if (max <= 1) return shape ? `🗡${shape}` : '';
  return `🏹${(u.minRange ?? 1) > 1 ? `${u.minRange}-` : ''}${max}${shape}`;
}

/** Squares a spell from your hand can target right now (mirror of the engine). */
export function spellTargets(game: GameView, cards: Record<string, Card>, spell: SpellStats): string[] {
  const units = (list: CardInstance[]) => list.filter((c) => c.pos);
  if (spell.effect === 'damage' || spell.effect === 'destroy') {
    const foes = units(game.opponent.battlefield).filter((u) => !u.shielded).map((u) => key(u.pos!));
    return spell.effect === 'damage' && spell.nexus ? [key(game.opponent.nexus), ...foes] : foes;
  }
  return units(game.you.battlefield)
    .filter((u) => !(spell.effect === 'heal' && u.hp >= (cards[u.code].unit?.hp ?? 0)) && !(spell.effect === 'shield' && u.shielded))
    .map((u) => key(u.pos!));
}

/** Spells that target the enemy (red aim) vs your own units (green aim). */
export const isHostileSpell = (spell: SpellStats) => spell.effect === 'damage' || spell.effect === 'destroy';

export const SPELL_LABEL: Record<SpellStats['effect'], string> = {
  damage: 'Damage',
  destroy: 'Destroy',
  heal: 'Heal',
  empower: 'Empower',
  haste: 'Haste',
  shield: 'Shield',
};

/** One line describing a spell, e.g. "Deal 1d6 damage to an enemy unit or Nexus". */
export function spellText(spell: SpellStats): string {
  const d = spell.dice ? formatDice(spell.dice) : '';
  switch (spell.effect) {
    case 'damage':
      return `Deal ${d} damage to an enemy unit${spell.nexus ? ' or the enemy Nexus' : ''}.`;
    case 'destroy':
      return 'Destroy an enemy unit.';
    case 'heal':
      return `Heal one of your units for ${d} HP.`;
    case 'empower':
      return `Your unit's next attack this turn deals +${d}.`;
    case 'haste':
      return `Your unit gains ${d} squares of movement this turn.`;
    case 'shield':
      return 'Your unit is immune to damage and enemy spells until your next turn.';
  }
}

/** Attack reach (spec 008): diamond by default (melee = 4 orthogonal neighbours); `line` or `diagonal` restrict it. */
export function inAttackRange(from: Sq, target: Sq, reach: AttackReach): boolean {
  const dx = Math.abs(from.x - target.x);
  const dy = Math.abs(from.y - target.y);
  if (!dx && !dy) return false;
  let d: number;
  if (reach.shape === 'line') {
    if (dx && dy) return false;
    d = dx + dy;
  } else if (reach.shape === 'diagonal') {
    if (dx !== dy) return false;
    d = dx;
  } else d = dx + dy;
  return d >= (reach.min ?? 1) && d <= reach.range;
}

/** Columns ordered center-first, for picking deploy squares */
export const DEPLOY_SORT = Array.from({ length: SIZE }, (_, x) => x).sort((a, b) => Math.abs(a - 4) - Math.abs(b - 4));

/** "2+1d6", or just "4" for flat damage (count 0, spec 008). */
export const formatDice = (d: DiceFormula) => (d.count ? `${d.base ? `${d.base}+` : ''}${d.count}d${d.sides}` : String(d.base));
export const diceRange = (d: DiceFormula) => [d.base + d.count, d.base + d.count * d.sides] as const;
export const ABILITY_LABEL = { heal: 'Heal', empower_attack: 'Empower attack', empower_move: 'Empower movement' } as const;

/** A move or attack order picked from the large card preview (then a square is chosen on the board). */
export type UnitOrder = { iid: string; kind: 'move' | 'attack' };

/** Squares a unit of yours can move to and targets it can attack right now (mirrors the engine rules). */
export function unitOptions(game: GameView, cards: Record<string, Card>, unit: CardInstance) {
  const reach = new Map<string, number>();
  const targets = new Set<string>();
  if (!unit.pos || unit.summoningSick) return { reach, targets };
  const me = game.you;
  const foe = game.opponent;
  const pieces: BoardPiece[] = [
    { pos: me.nexus, owner: me.id, nexus: true },
    { pos: foe.nexus, owner: foe.id, nexus: true },
    ...me.battlefield.filter((c) => c.pos).map((c) => ({ pos: c.pos!, owner: me.id })),
    ...foe.battlefield.filter((c) => c.pos).map((c) => ({ pos: c.pos!, owner: foe.id })),
  ];
  if (unit.movesLeft > 0) for (const [k, v] of reachable(unit.pos, me.id, unit.movesLeft, pieces, game.terrain, cards[unit.code].unit?.terrain?.type)) reach.set(k, v);
  if (!unit.attacked) {
    const reach = reachOf(game, cards[unit.code], unit);
    for (const s of [foe.nexus, ...foe.battlefield.filter((c) => c.pos).map((c) => c.pos!)]) if (inAttackRange(unit.pos, s, reach)) targets.add(key(s));
  }
  return { reach, targets };
}

/** Compact attack label for tokens: "2+d6" or a flat "4", plus any bonus dice ("4+d4"). */
export function attackLabel(attack: DiceFormula, bonus: { count: number; sides: number }[] = []): string {
  const dice = (d: { count: number; sides: number }) => (d.count ? `${d.count > 1 ? d.count : ''}d${d.sides}` : '');
  return [attack.base || !attack.count ? String(attack.base) : '', dice(attack), ...bonus.map(dice)].filter(Boolean).join('+');
}

/** Extra attack dice a unit on the board has right now: empower bonuses and its active terrain perk (+1d4). */
export function liveBonusDice(game: GameView, card: Card, unit: CardInstance): { count: number; sides: number }[] {
  return perkOf(game, card, unit) === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice;
}

/** Min–max damage of an attack plus bonus dice. */
export function attackRange(attack: DiceFormula, bonus: { count: number; sides: number }[] = []): [number, number] {
  const [min, max] = diceRange(attack);
  return [min + bonus.reduce((a, d) => a + d.count, 0), max + bonus.reduce((a, d) => a + d.count * d.sides, 0)];
}

/** What one of your units can still do this turn: drag (move/attack somewhere) and any (including its ability). */
export type UnitActions = { drag: boolean; any: boolean };

/**
 * Squares a unit (yours or the enemy's) can move over, its own square included, for the hover outline.
 * During its owner's turn: what it has left; otherwise its full speed (what it will have on its next turn).
 */
export function moveRegion(game: GameView, cards: Record<string, Card>, unit: CardInstance): Set<string> {
  const out = new Set<string>();
  if (!unit.pos) return out;
  out.add(key(unit.pos));
  const mine = game.you.battlefield.some((c) => c.iid === unit.iid);
  const owner = mine ? game.you : game.opponent;
  const stats = cards[unit.code].unit;
  if (!stats) return out;
  const ownersTurn = game.activePlayerId === owner.id;
  const moves = ownersTurn && !unit.summoningSick ? unit.movesLeft : Math.floor(stats.speed / FEET_PER_SQUARE);
  const pieces: BoardPiece[] = [
    { pos: game.you.nexus, owner: game.you.id, nexus: true },
    { pos: game.opponent.nexus, owner: game.opponent.id, nexus: true },
    ...game.you.battlefield.filter((c) => c.pos && c.iid !== unit.iid).map((c) => ({ pos: c.pos!, owner: game.you.id })),
    ...game.opponent.battlefield.filter((c) => c.pos && c.iid !== unit.iid).map((c) => ({ pos: c.pos!, owner: game.opponent.id })),
  ];
  for (const k of reachable(unit.pos, owner.id, moves, pieces, game.terrain, stats.terrain?.type).keys()) out.add(k);
  return out;
}

/** Outline edges of a set of squares: for each square, which sides border a square outside the set. */
export function outlineEdges(region: Set<string>): Map<string, { n: boolean; s: boolean; e: boolean; w: boolean }> {
  const edges = new Map<string, { n: boolean; s: boolean; e: boolean; w: boolean }>();
  for (const k of region) {
    const [x, y] = k.split(',').map(Number);
    edges.set(k, { n: !region.has(`${x},${y - 1}`), s: !region.has(`${x},${y + 1}`), e: !region.has(`${x + 1},${y}`), w: !region.has(`${x - 1},${y}`) });
  }
  return edges;
}
