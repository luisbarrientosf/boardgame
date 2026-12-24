/**
 * Pure board geometry and targeting for the tactics board (specs 007, 008, 010). The wording lives in cardText.ts.
 * Mirror of backend/src/modules/game/domain/board-geometry.ts — keep both in sync.
 */
import type { AbilityKind, Card, CardInstance, DiceFormula, GameView, SpellStats, Terrain } from '../api/types';

export interface Sq {
  x: number;
  y: number;
}

export interface BoardPiece {
  pos: Sq;
  owner: string;
  nexus?: boolean;
}

export const FEET_PER_SQUARE = 5;
export const key = (s: Sq) => `${s.x},${s.y}`;
export const inBounds = (s: Sq, size: number) => s.x >= 0 && s.y >= 0 && s.x < size && s.y < size;
/** Every square of a board, row by row */
export const allSquares = (size: number): Sq[] => Array.from({ length: size * size }, (_, i) => ({ x: i % size, y: Math.floor(i / size) }));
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

export function isDeploySquare(homeRow: number, s: Sq, size: number, depth = 2): boolean {
  return inBounds(s, size) && Math.abs(s.y - homeRow) < depth;
}

// ---------------------------------------------------------------- terrain (spec 008)

export type TerrainMap = Terrain[][] | null | undefined;
export const TERRAIN_COST: Record<Terrain, number> = { plains: 1, forest: 2, sand: 2, river: 2, mountain: 3 };
export const terrainAt = (map: TerrainMap, s: Sq): Terrain => map?.[s.y]?.[s.x] ?? 'plains';
export const stepCost = (map: TerrainMap, s: Sq, home?: Terrain) => {
  const t = terrainAt(map, s);
  return t === home ? 1 : TERRAIN_COST[t];
};

/**
 * Squares a unit can reach and their movement cost (mirror of the engine): 4 directions, each step costs the terrain
 * entered (1 for its home terrain); allies can be passed through; first step always allowed while it has movement.
 */
export function reachable(from: Sq, owner: string, moves: number, pieces: BoardPiece[], size: number, terrain?: TerrainMap, home?: Terrain): Map<string, number> {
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
      if (!inBounds(n, size)) continue;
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
    if (inBounds(n, size) && !occupied.has(k) && !result.has(k)) result.set(k, moves);
  }
  return result;
}

export interface AttackReach {
  range: number;
  shape?: 'diamond' | 'line' | 'diagonal';
  min?: number;
}

/** Attack reach of a unit where it stands: weapon and terrain are already in `live` (spec 010). */
export const reachOf = (card: Card, unit: CardInstance): AttackReach => ({ range: unit.live?.range ?? card.unit?.range ?? 1, shape: card.unit?.attackShape, min: card.unit?.minRange });

export type ReachStats = { range: number; attackShape?: 'line' | 'diagonal'; minRange?: number };

/** Short badge: 3, 3╋ (lines), 2✕ (diagonals), 2-3 (min range). Melee without a special shape: empty. */
export function reachBadge(u: ReachStats, max = u.range): string {
  const shape = u.attackShape === 'line' ? '╋' : u.attackShape === 'diagonal' ? '✕' : '';
  if (max <= 1) return shape;
  return `${(u.minRange ?? 1) > 1 && u.minRange !== max ? `${u.minRange}-` : ''}${max}${shape}`;
}

const onBoard = (list: CardInstance[]) => list.filter((c) => c.pos);
const isCreature = (cards: Record<string, Card>) => (c: CardInstance) => cards[c.code]?.type === 'creature';
const hurt = (cards: Record<string, Card>) => (c: CardInstance) => c.hp < (c.live?.maxHp ?? cards[c.code]?.unit?.hp ?? 0);

/** Can this unit of yours move (its movement left aside)? */
export const canMove = (cards: Record<string, Card>, unit: CardInstance) =>
  cards[unit.code]?.type === 'creature' && (!unit.summoningSick || !!unit.live?.keywords.includes('rush')) && !unit.rooted;
export const canAttack = (cards: Record<string, Card>, unit: CardInstance) =>
  cards[unit.code]?.type === 'creature' && !unit.attacked && (!unit.summoningSick || !!unit.live?.keywords.includes('ambush')) && !unit.disarmed;

/** Squares where a card from your hand can go right now (mirror of the engine's `castTargets`). */
export function castTargets(game: GameView, cards: Record<string, Card>, card: Card): string[] {
  const at = (list: CardInstance[]) => list.map((u) => key(u.pos!));
  const mine = onBoard(game.you.battlefield);
  if (card.type === 'spell') return spellTargets(game, cards, card.spell!);
  if (card.type === 'weapon') return at(mine.filter(isCreature(cards)));
  if (card.type !== 'creature' && card.type !== 'artifact') return [];
  const taken = new Set(boardPieces(game).map((p) => key(p.pos)));
  const nearAlly = (s: Sq) => card.type === 'artifact' && mine.some((u) => isCreature(cards)(u) && manhattan(u.pos!, s) === 1);
  return allSquares(game.size)
    .filter((s) => !taken.has(key(s)) && (isDeploySquare(game.you.homeRow, s, game.size) || nearAlly(s)))
    .map(key);
}

/** Squares a spell from your hand can target right now (mirror of the engine). */
export function spellTargets(game: GameView, cards: Record<string, Card>, spell: SpellStats): string[] {
  const mine = onBoard(game.you.battlefield);
  const foes = onBoard(game.opponent.battlefield).filter((u) => !u.shielded);
  const at = (list: CardInstance[]) => list.map((u) => key(u.pos!));
  const myTurn = game.activePlayerId === game.you.id;
  switch (spell.effect) {
    case 'damage':
    case 'destroy':
      return [...(spell.nexus ? [key(game.opponent.nexus)] : []), ...at(foes)];
    case 'disarm':
    case 'root':
    case 'stun':
      return at(foes.filter(isCreature(cards)));
    case 'draw':
      return [key(game.you.nexus)];
    case 'heal':
      return at(mine.filter(hurt(cards)));
    case 'shield':
      return at(mine.filter((u) => !u.shielded));
    case 'empower':
      return myTurn && game.phase !== 'main2' ? at(mine.filter((u) => isCreature(cards)(u) && !u.attacked)) : [];
    case 'haste':
      return myTurn && game.phase !== 'combat' ? at(mine.filter((u) => canMove(cards, u))) : [];
  }
}

/** Abilities that need a target square */
const TARGETED: AbilityKind[] = ['mend', 'root', 'disarm'];
export const needsTarget = (card: Card) => !!card.unit?.ability && TARGETED.includes(card.unit.ability.kind);

/** Squares the targeted ability of one of your units can choose. */
export function abilityTargets(game: GameView, cards: Record<string, Card>, unit: CardInstance): string[] {
  const ability = cards[unit.code]?.unit?.ability;
  if (!ability || !unit.pos || !TARGETED.includes(ability.kind)) return [];
  const near = (u: CardInstance) => manhattan(u.pos!, unit.pos!) <= (ability.range ?? 1);
  const list =
    ability.kind === 'mend'
      ? onBoard(game.you.battlefield).filter((u) => near(u) && hurt(cards)(u))
      : onBoard(game.opponent.battlefield).filter((u) => near(u) && isCreature(cards)(u) && !u.shielded);
  return list.map((u) => key(u.pos!));
}

/** Can one of your units use its ability now, apart from its mana? (mirror of the engine) */
export function abilityReady(game: GameView, cards: Record<string, Card>, unit: CardInstance): boolean {
  const ability = cards[unit.code]?.unit?.ability;
  if (!ability || !unit.pos || unit.abilityUsed) return false;
  const myTurn = game.activePlayerId === game.you.id;
  switch (ability.kind) {
    case 'heal':
      return hurt(cards)(unit);
    case 'empower_attack':
      return myTurn && game.phase !== 'main2' && !unit.attacked;
    case 'empower_move':
      return myTurn && game.phase !== 'combat' && canMove(cards, unit);
    case 'shield':
      return !unit.shielded;
    case 'draw':
      return true;
    default:
      return abilityTargets(game, cards, unit).length > 0;
  }
}

/** Spells and abilities that target the enemy (red aim) vs your own side (green aim). */
export const isHostileSpell = (spell: SpellStats) => ['damage', 'destroy', 'disarm', 'root', 'stun'].includes(spell.effect);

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

/** "2+1d6", or just "4" for flat damage (count 0, spec 008). */
export const formatDice = (d: DiceFormula) => (d.count ? `${d.base ? `${d.base}+` : ''}${d.count}d${d.sides}` : String(d.base));
export const diceRange = (d: DiceFormula) => [d.base + d.count, d.base + d.count * d.sides] as const;
/** An order picked from the large card preview (then a square is chosen on the board). */
export type UnitOrder = { iid: string; kind: 'move' | 'attack' | 'ability' };

/** Everything that stands on the board, both nexuses included. */
export function boardPieces(game: GameView, except?: string): BoardPiece[] {
  return [game.you, game.opponent].flatMap((p) => [
    { pos: p.nexus, owner: p.id, nexus: true },
    ...p.battlefield.filter((c) => c.pos && c.iid !== except).map((c) => ({ pos: c.pos!, owner: p.id })),
  ]);
}

export const isDeclared = (game: GameView, iid: string) => game.attacks.some((a) => a.iid === iid);

/**
 * Squares a unit of yours can move to and targets it can attack right now (mirrors the engine rules).
 * Once it has declared or made its attack there are no targets left to show.
 */
export function unitOptions(game: GameView, cards: Record<string, Card>, unit: CardInstance) {
  const reach = new Map<string, number>();
  const targets = new Set<string>();
  if (!unit.pos || game.phase === 'combat' || game.activePlayerId !== game.you.id) return { reach, targets };
  const card = cards[unit.code];
  if (unit.movesLeft > 0 && canMove(cards, unit))
    for (const [k, v] of reachable(unit.pos, game.you.id, unit.movesLeft, boardPieces(game), game.size, game.terrain, card.unit?.terrain?.type)) reach.set(k, v);
  if (game.phase === 'main1' && canAttack(cards, unit) && !isDeclared(game, unit.iid)) {
    const range = reachOf(card, unit);
    for (const s of [game.opponent.nexus, ...onBoard(game.opponent.battlefield).map((c) => c.pos!)]) if (inAttackRange(unit.pos, s, range)) targets.add(key(s));
  }
  return { reach, targets };
}

/** Will this unit still attack this turn? If not, its attack range is not shown (spec 010). */
export function attackPending(game: GameView, unit: CardInstance): boolean {
  if (unit.live?.range === 0) return false;
  const ownersTurn = game.activePlayerId === (game.you.battlefield.some((c) => c.iid === unit.iid) ? game.you.id : game.opponent.id);
  return !ownersTurn || (game.phase === 'main1' && !unit.attacked && !isDeclared(game, unit.iid));
}

type BonusDie = { count: number; sides: number };

/** Compact attack label for tokens: "2+d6" or a flat "4", with flat bonuses added in and bonus dice after ("5+d4"). */
export function attackLabel(attack: DiceFormula, bonus: BonusDie[] = [], flat = 0): string {
  const dice = (d: BonusDie) => (d.count ? `${d.count > 1 ? d.count : ''}d${d.sides}` : '');
  const all = [dice(attack), ...bonus.map(dice)].filter(Boolean);
  const base = attack.base + flat;
  if (!all.length) return String(Math.max(0, base));
  const label = all.join('+');
  return base > 0 ? `${base}+${label}` : base < 0 ? `${label}−${-base}` : label;
}

/** Extra attack dice a unit on the board has right now: empower bonuses and its active terrain perk (+1d4). */
export const liveBonusDice = (unit: CardInstance): BonusDie[] => (unit.live?.perk === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice);

/** Min–max damage of an attack plus bonus dice and flat bonuses. */
export function attackRange(attack: DiceFormula, bonus: BonusDie[] = [], flat = 0): [number, number] {
  const [min, max] = diceRange(attack);
  return [Math.max(0, min + flat + bonus.reduce((a, d) => a + d.count, 0)), Math.max(0, max + flat + bonus.reduce((a, d) => a + d.count * d.sides, 0))];
}

/** "3–8", or a single number when there is nothing random (spec 010). */
export const rangeText = ([min, max]: readonly [number, number]) => (min === max ? String(min) : `${min}–${max}`);

/** Damage a unit of the table deals with one attack now. */
export const unitDamage = (card: Card, unit: CardInstance) => attackRange(card.unit!.attack, liveBonusDice(unit), unit.live?.attack ?? 0);

/** What one of your units can still do this turn: drag (move/attack somewhere) and any (including its ability). */
export type UnitActions = { drag: boolean; any: boolean };

/**
 * Squares a unit (yours or the enemy's) can move over, its own square included, for the hover outline.
 * During its owner's turn: what it has left; otherwise its full speed (what it will have on its next turn).
 */
export function moveRegion(game: GameView, cards: Record<string, Card>, unit: CardInstance): Set<string> {
  const out = new Set<string>();
  const card = cards[unit.code];
  if (!unit.pos || card?.type !== 'creature') return out;
  out.add(key(unit.pos));
  const owner = game.you.battlefield.some((c) => c.iid === unit.iid) ? game.you.id : game.opponent.id;
  const ownersTurn = game.activePlayerId === owner;
  const moves = unit.rooted ? 0 : ownersTurn && canMove(cards, unit) ? unit.movesLeft : (unit.live?.speed ?? 0);
  for (const k of reachable(unit.pos, owner, moves, boardPieces(game, unit.iid), game.size, game.terrain, card.unit?.terrain?.type).keys()) out.add(k);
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
