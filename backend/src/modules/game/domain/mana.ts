import { COLORS, Color, ManaCost } from '../../catalog/domain/card';
import { ManaPool } from './game-state';

export interface ManaSource {
  iid: string;
  color: Color;
}

export interface PaymentPlan {
  /** Lands that must be tapped to complete the payment */
  tap: string[];
  /** Pool after paying */
  pool: ManaPool;
}

/**
 * Pays a cost using floating mana first, then untapped lands.
 * Colored pips are satisfied first (exact color), generic last using whatever is left,
 * preferring floating mana, then lands of colors not needed by the cost.
 * Returns null when the cost cannot be paid.
 */
export function planPayment(cost: ManaCost, pool: ManaPool, lands: ManaSource[]): PaymentPlan | null {
  const remainingPool: ManaPool = { ...pool };
  const available = [...lands];
  const tap: string[] = [];

  for (const color of COLORS) {
    let need = cost.colored[color] ?? 0;
    const fromPool = Math.min(need, remainingPool[color]);
    remainingPool[color] -= fromPool;
    need -= fromPool;
    while (need > 0) {
      const index = available.findIndex((l) => l.color === color);
      if (index < 0) return null;
      tap.push(available.splice(index, 1)[0].iid);
      need--;
    }
  }

  let generic = cost.generic;
  for (const color of COLORS) {
    const used = Math.min(generic, remainingPool[color]);
    remainingPool[color] -= used;
    generic -= used;
  }
  const neededColors = new Set(Object.keys(cost.colored));
  available.sort((a, b) => Number(neededColors.has(a.color)) - Number(neededColors.has(b.color)));
  while (generic > 0) {
    const land = available.shift();
    if (!land) return null;
    tap.push(land.iid);
    generic--;
  }
  return { tap, pool: remainingPool };
}

export function formatCost(cost: ManaCost): string {
  const pips = COLORS.flatMap((c) => Array<string>(cost.colored[c] ?? 0).fill(c)).join('');
  return `${cost.generic || ''}${pips}` || '0';
}
