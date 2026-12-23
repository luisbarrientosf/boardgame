/**
 * Illustrations live in `public/art` (see docs/art-direction.md):
 * `cards/<code>.webp` full paintings, `thumbs/<code>.webp` 300 px versions for tokens, hands and lists,
 * `ui/<name>.webp` backgrounds, packs and board textures.
 */
export const cardArt = (code: string) => `/art/cards/${code}.webp`;
export const cardThumb = (code: string) => `/art/thumbs/${code}.webp`;
export const uiArt = (name: string) => `/art/ui/${name}.webp`;
