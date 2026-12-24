import type { Square } from '../../../shared/api/types';
import { key } from '../../../shared/game/board';

/** A square on the screen: its centre and side in pixels */
export interface Spot {
  x: number;
  y: number;
  size: number;
}

/** The 3D board registers where its squares are on screen; the 2D board is measured from the DOM. */
export const squareLocator: { current: ((s: Square) => Spot) | null } = { current: null };

export function spot(s: Square): Spot | null {
  if (squareLocator.current) return squareLocator.current(s);
  const r = document.querySelector(`[data-board-cell="${key(s)}"]`)?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width } : null;
}
