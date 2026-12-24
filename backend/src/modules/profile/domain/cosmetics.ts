/** Looks a player can pick in the profile (spec 011). The drawings live in the client, under the same ids. */
export const DICE_SKINS = ['nexus', 'obsidian', 'ivory', 'jade', 'lava', 'frost', 'sakura', 'cosmos'] as const;
export type DiceSkin = (typeof DICE_SKINS)[number];

export const CARD_BACKS = ['classic', 'dragon', 'moon', 'tide', 'forest', 'sun', 'sakura', 'clockwork'] as const;
export type CardBack = (typeof CARD_BACKS)[number];

export interface Cosmetics {
  diceSkin: DiceSkin;
  cardBack: CardBack;
}
export const DEFAULT_COSMETICS: Cosmetics = { diceSkin: 'nexus', cardBack: 'classic' };

const known = <T extends string>(ids: readonly T[], id: string, fallback: T): T => (ids.includes(id as T) ? (id as T) : fallback);

/** Stored looks may name a design that no longer exists: those fall back to the default one. */
export const toCosmetics = (stored: { diceSkin: string; cardBack: string } | null): Cosmetics => ({
  diceSkin: known(DICE_SKINS, stored?.diceSkin ?? '', DEFAULT_COSMETICS.diceSkin),
  cardBack: known(CARD_BACKS, stored?.cardBack ?? '', DEFAULT_COSMETICS.cardBack),
});
