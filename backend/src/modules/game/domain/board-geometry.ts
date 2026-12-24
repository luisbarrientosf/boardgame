/**
 * Pure board geometry for the tactics board (specs 007, 008, 010). The board size belongs to each game.
 * Framework-free and dependency-free so the frontend keeps an identical copy (frontend/src/shared/game/board.ts).
 */
export interface Sq {
  x: number;
  y: number;
}

export interface BoardPiece {
  pos: Sq;
  owner: string;
  /** Nexus squares block movement for everyone */
  nexus?: boolean;
}

export const key = (s: Sq) => `${s.x},${s.y}`;
export const inBounds = (s: Sq, size: number) => s.x >= 0 && s.y >= 0 && s.x < size && s.y < size;
export const chebyshev = (a: Sq, b: Sq) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const sameSq = (a: Sq, b: Sq) => a.x === b.x && a.y === b.y;

export const manhattan = (a: Sq, b: Sq) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Movement is orthogonal only (spec 008): the reach of a unit is a diamond. */
const DIRS: Sq[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Deploy zone: the owner's home row and the next one toward the center. */
export function isDeploySquare(homeRow: number, s: Sq, size: number, depth = 2): boolean {
  return inBounds(s, size) && Math.abs(s.y - homeRow) < depth;
}

// ---------------------------------------------------------------- terrain (spec 008)

export type Terrain = 'plains' | 'forest' | 'sand' | 'river' | 'mountain';
/** terrain[y][x] */
export type TerrainMap = Terrain[][];

export const TERRAIN_COST: Record<Terrain, number> = { plains: 1, forest: 2, sand: 2, river: 2, mountain: 3 };

export const terrainAt = (map: TerrainMap | undefined, s: Sq): Terrain => map?.[s.y]?.[s.x] ?? 'plains';

/** Cost of entering a square: its terrain cost, or 1 for a unit at home there. */
export const stepCost = (map: TerrainMap | undefined, s: Sq, home?: Terrain) => {
  const t = terrainAt(map, s);
  return t === home ? 1 : TERRAIN_COST[t];
};

/**
 * Random point-symmetric terrain: square (x, y) mirrors (size-1-x, size-1-y), so both players get the same board.
 * Home rows stay plains; mountains never enter the deploy zone; a river crosses the middle row with fords.
 */
export function generateTerrain(rng: () => number, size: number): TerrainMap {
  const map: TerrainMap = Array.from({ length: size }, () => Array<Terrain>(size).fill('plains'));
  const mid = Math.floor(size / 2);
  const set = (x: number, y: number, t: Terrain) => {
    if (!inBounds({ x, y }, size) || y === 0 || y === size - 1) return;
    if (t === 'mountain' && (y <= 1 || y >= size - 2)) return;
    map[y][x] = t;
    map[size - 1 - y][size - 1 - x] = t;
  };
  const int = (n: number) => Math.floor(rng() * n);

  // River across the middle row (it mirrors onto itself), with a pair of symmetric fords (+ maybe one in the center)
  if (rng() < 0.8) {
    for (let x = 0; x < size; x++) map[mid][x] = 'river';
    const x = int(mid);
    map[mid][x] = 'plains';
    map[mid][size - 1 - x] = 'plains';
    if (rng() < 0.4) map[mid][mid] = 'plains';
  }
  // Clusters on one half (rows 1..mid-1), mirrored onto the other
  const cluster = (t: Terrain, squares: number) => {
    let x = int(size);
    let y = 1 + int(mid - 1);
    for (let i = 0; i < squares; i++) {
      if (map[y]?.[x] === 'plains' && y !== mid) set(x, y, t);
      const d = DIRS[int(4)];
      x = Math.max(0, Math.min(size - 1, x + d.x));
      y = Math.max(1, Math.min(mid - 1, y + d.y));
    }
  };
  // Smaller boards get smaller clusters, so there is always open ground
  const small = size < 9 ? 1 : 0;
  for (let i = 0; i < 2; i++) cluster('forest', 3 - small + int(3 - small));
  cluster('sand', 2 - small + int(2));
  if (rng() < 0.85) cluster('mountain', 1 + int(3 - small));
  return map;
}

/**
 * Squares a unit can reach this turn and their movement cost (spec 008): 4 directions, each step costs the
 * terrain entered (1 for its home terrain). Allies can be passed through but not ended on; enemies and nexuses block.
 * First step rule: an adjacent square is always reachable while the unit has movement left (it spends it all).
 */
export function reachable(from: Sq, owner: string, moves: number, pieces: BoardPiece[], size: number, terrain?: TerrainMap, home?: Terrain): Map<string, number> {
  const occupied = new Map(pieces.map((p) => [key(p.pos), p]));
  const best = new Map<string, number>([[key(from), 0]]);
  const result = new Map<string, number>();
  if (moves <= 0) return result;
  const blocked = (piece: BoardPiece | undefined) => !!piece && (piece.nexus || piece.owner !== owner);
  // Dijkstra on a tiny board: a sorted array is plenty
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
      if (blocked(piece)) continue;
      const c = cost + stepCost(terrain, n, home);
      if (c > moves || c >= (best.get(k) ?? Infinity)) continue;
      best.set(k, c);
      queue.push({ s: n, cost: c });
      if (!piece) result.set(k, c);
    }
  }
  // First step rule
  for (const d of DIRS) {
    const n = { x: from.x + d.x, y: from.y + d.y };
    const k = key(n);
    if (inBounds(n, size) && !occupied.has(k) && !result.has(k)) result.set(k, moves);
  }
  return result;
}

/** How a unit attacks (spec 008): max distance, pattern and minimum distance. */
export interface AttackReach {
  range: number;
  shape?: 'diamond' | 'line' | 'diagonal';
  min?: number;
}

/**
 * Attack reach (spec 008). Default: a diamond (Manhattan distance min..range, so melee = the 4 orthogonal neighbours).
 * `line`: same row or column only. `diagonal`: true diagonals only (distance = steps along the diagonal).
 */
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

/** Max range including a `range` terrain perk (ranged units only). */
export function effectiveRange(range: number, perkRange: boolean): number {
  return range > 1 && perkRange ? range + 1 : range;
}
