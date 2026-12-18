/**
 * Pure board geometry for the 9×9 tactics board (spec 007).
 * Mirror of backend/src/modules/game/domain/board-geometry.ts — keep both in sync.
 */
import type { DiceFormula } from '../api/types';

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

const DIRS: Sq[] = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: dx, y: dy }))).filter((d) => d.x || d.y);

export function isDeploySquare(homeRow: number, s: Sq, depth = 2): boolean {
  return inBounds(s) && Math.abs(s.y - homeRow) < depth;
}

export function reachable(from: Sq, owner: string, moves: number, pieces: BoardPiece[]): Map<string, number> {
  const occupied = new Map(pieces.map((p) => [key(p.pos), p]));
  const costs = new Map<string, number>([[key(from), 0]]);
  const result = new Map<string, number>();
  let frontier: Sq[] = [from];
  for (let step = 1; step <= moves && frontier.length; step++) {
    const next: Sq[] = [];
    for (const s of frontier) {
      for (const d of DIRS) {
        const n = { x: s.x + d.x, y: s.y + d.y };
        const k = key(n);
        if (!inBounds(n) || costs.has(k)) continue;
        const piece = occupied.get(k);
        if (piece && (piece.nexus || piece.owner !== owner)) continue;
        costs.set(k, step);
        next.push(n);
        if (!piece) result.set(k, step);
      }
    }
    frontier = next;
  }
  return result;
}

export function inAttackRange(from: Sq, target: Sq, range: number): boolean {
  if (sameSq(from, target)) return false;
  if (range <= 1) return chebyshev(from, target) === 1;
  const dx = Math.abs(from.x - target.x);
  const dy = Math.abs(from.y - target.y);
  return (dx === 0 || dy === 0) && dx + dy <= range;
}

/** Columns ordered center-first, for picking deploy squares */
export const DEPLOY_SORT = Array.from({ length: SIZE }, (_, x) => x).sort((a, b) => Math.abs(a - 4) - Math.abs(b - 4));

export const formatDice = (d: DiceFormula) => `${d.base ? `${d.base}+` : ''}${d.count}d${d.sides}`;
export const diceRange = (d: DiceFormula) => [d.base + d.count, d.base + d.count * d.sides] as const;
export const ABILITY_LABEL = { heal: 'Heal', empower_attack: 'Empower attack', empower_move: 'Empower movement' } as const;
