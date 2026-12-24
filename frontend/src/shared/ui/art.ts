import type { CardBackId } from '../api/types';

/**
 * Illustrations live in `public/art` (see docs/art-direction.md):
 * `cards/<code>.webp` full paintings, `thumbs/<code>.webp` 300 px versions for hands and lists,
 * `tokens/<code>.webp` square portraits around the face for units on the board (scripts/art/focus.py),
 * `ui/<name>.webp` backgrounds, packs and board textures.
 */
export const cardArt = (code: string) => `/art/cards/${code}.webp`;
export const cardThumb = (code: string) => `/art/thumbs/${code}.webp`;
export const tokenArt = (code: string) => `/art/tokens/${code}.webp`;
export const uiArt = (name: string) => `/art/ui/${name}.webp`;
/** Back of the cards (spec 011) */
export const backArt = (id: CardBackId) => uiArt(id === 'classic' ? 'card-back' : `back-${id}`);
