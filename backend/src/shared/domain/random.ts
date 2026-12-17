import { randomInt } from 'crypto';

/** Cryptographically strong Fisher-Yates shuffle (returns a new array). */
export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function pickRandom<T>(items: readonly T[]): T {
  return items[randomInt(items.length)];
}

export function chance(probability: number): boolean {
  return randomInt(1_000_000) < probability * 1_000_000;
}
