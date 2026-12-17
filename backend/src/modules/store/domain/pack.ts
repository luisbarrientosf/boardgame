import { CardDefinition, Rarity } from '../../catalog/domain/card';
import { chance, pickRandom } from '../../../shared/domain/random';

export interface PackSlot {
  rarity: Rarity;
  count: number;
  /** Probability that a slot upgrades to the next rarity (e.g. rare -> mythic). */
  upgradeChance?: number;
}

export interface PackType {
  id: string;
  name: string;
  description: string;
  price: number;
  slots: PackSlot[];
}

export const PACK_TYPES: PackType[] = [
  {
    id: 'genesis-booster',
    name: 'Genesis Booster',
    description: '10 cards: 6 commons, 3 uncommons and 1 rare (1 in 8 is mythic).',
    price: 100,
    slots: [
      { rarity: 'common', count: 6 },
      { rarity: 'uncommon', count: 3 },
      { rarity: 'rare', count: 1, upgradeChance: 1 / 8 },
    ],
  },
  {
    id: 'genesis-vault',
    name: 'Genesis Vault',
    description: '5 premium cards: 2 uncommons and 3 rares (each 1 in 4 is mythic).',
    price: 300,
    slots: [
      { rarity: 'uncommon', count: 2 },
      { rarity: 'rare', count: 3, upgradeChance: 1 / 4 },
    ],
  },
];

const NEXT: Partial<Record<Rarity, Rarity>> = { common: 'uncommon', uncommon: 'rare', rare: 'mythic' };

/** Domain service: rolls the contents of a pack from the card pool (lands excluded). */
export function generatePack(type: PackType, pool: CardDefinition[]): CardDefinition[] {
  const byRarity = (rarity: Rarity) => pool.filter((c) => c.type !== 'land' && c.rarity === rarity);
  const result: CardDefinition[] = [];
  for (const slot of type.slots) {
    for (let i = 0; i < slot.count; i++) {
      const upgraded = slot.upgradeChance && chance(slot.upgradeChance) ? NEXT[slot.rarity] : undefined;
      result.push(pickRandom(byRarity(upgraded ?? slot.rarity)));
    }
  }
  return result;
}

export interface Pack {
  id: string;
  userId: string;
  packType: string;
  purchasedAt: Date;
  openedAt: Date | null;
  contents: string[] | null;
}

export abstract class PackRepository {
  abstract create(userId: string, packType: string): Promise<Pack>;
  abstract listUnopened(userId: string): Promise<Pack[]>;
  /** Atomically marks a pack as opened with its contents. Returns false if not found / already opened. */
  abstract markOpened(userId: string, packId: string, contents: string[]): Promise<boolean>;
}
