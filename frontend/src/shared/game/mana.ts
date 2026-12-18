import type { Card, CardInstance, Color, ManaPool } from '../api/types';

export const COLORS: Color[] = ['W', 'U', 'B', 'R', 'G'];

export function parseCost(notation: string) {
  const generic = Number(notation.match(/^\d+/)?.[0] ?? 0);
  const colored: Partial<Record<Color, number>> = {};
  for (const s of notation.replace(/^\d+/, '')) colored[s as Color] = (colored[s as Color] ?? 0) + 1;
  return { generic, colored };
}

/** Client-side mirror of the server payment rules, used only to highlight castable cards. */
export function canAfford(card: Card, pool: ManaPool, battlefield: CardInstance[], cards: Record<string, Card>): boolean {
  return canAffordCost(card.manaCost, pool, battlefield, cards);
}

export function canAffordCost(notation: string, pool: ManaPool, battlefield: CardInstance[], cards: Record<string, Card>): boolean {
  const cost = parseCost(notation);
  const remaining = { ...pool };
  const lands = battlefield.filter((c) => !c.tapped && cards[c.code]?.type === 'land').map((c) => cards[c.code].produces!);
  for (const color of COLORS) {
    let need = cost.colored[color] ?? 0;
    const used = Math.min(need, remaining[color]);
    remaining[color] -= used;
    need -= used;
    while (need > 0) {
      const i = lands.indexOf(color);
      if (i < 0) return false;
      lands.splice(i, 1);
      need--;
    }
  }
  const floating = COLORS.reduce((sum, c) => sum + remaining[c], 0);
  return floating + lands.length >= cost.generic;
}
