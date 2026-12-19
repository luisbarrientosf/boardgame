/**
 * Pure board geometry for the 9×9 tactics board (spec 007).
 * Mirror of backend/src/modules/game/domain/board-geometry.ts — keep both in sync.
 */
import type { Card, CardInstance, DiceFormula, GameView } from '../api/types';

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
  if (unit.movesLeft > 0) for (const [k, v] of reachable(unit.pos, me.id, unit.movesLeft, pieces)) reach.set(k, v);
  if (!unit.attacked) {
    const range = cards[unit.code].unit!.range;
    for (const s of [foe.nexus, ...foe.battlefield.filter((c) => c.pos).map((c) => c.pos!)]) if (inAttackRange(unit.pos, s, range)) targets.add(key(s));
  }
  return { reach, targets };
}

/** Compact attack label for tokens: "2+d6", plus any empower bonus dice ("2+d6+d4"). */
export function attackLabel(attack: DiceFormula, bonus: { count: number; sides: number }[] = []): string {
  const dice = (d: { count: number; sides: number }) => `${d.count > 1 ? d.count : ''}d${d.sides}`;
  return [attack.base ? String(attack.base) : '', dice(attack), ...bonus.map(dice)].filter(Boolean).join('+');
}

/** What one of your units can still do this turn: drag (move/attack somewhere) and any (including its ability). */
export type UnitActions = { drag: boolean; any: boolean };
