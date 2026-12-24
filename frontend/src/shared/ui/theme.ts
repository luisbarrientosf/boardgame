import type { Card, Color, Rarity } from '../api/types';
import { t } from '../i18n';

export interface RealmTheme {
  name: string;
  /** Metal of the card frame: light, mid, dark */
  metal: [string, string, string];
  /** Card body behind the text (near black, tinted by the realm) */
  body: string;
  /** Glow used by effects of this realm */
  glow: string;
  accent: string;
  pip: { from: string; to: string; ink: string };
}

/** A realm, or C for colorless cards (spec 010) */
export type Realm = Color | 'C';

/** The five realms, plus the steel of colorless cards. Black card bodies; the realm shows in the metal, the glow and the painting. */
export const COLOR_META: Record<Realm, RealmTheme> = {
  W: { get name() { return t('Dawn'); }, metal: ['#fff1c9', '#d8b25e', '#7d5a20'], body: '#14100a', glow: '#ffdf8a', accent: 'text-amber-100', pip: { from: '#fffbe6', to: '#e2c47a', ink: '#5c4310' } },
  U: { get name() { return t('Tide'); }, metal: ['#c8ecff', '#4a9ed6', '#17416d'], body: '#060f1a', glow: '#5cc4ff', accent: 'text-sky-200', pip: { from: '#a9e2ff', to: '#2b7fc0', ink: '#062a49' } },
  B: { get name() { return t('Dusk'); }, metal: ['#dccbf7', '#8b65cb', '#35215a'], body: '#0e0917', glow: '#b087ff', accent: 'text-violet-200', pip: { from: '#b9a0e6', to: '#4d3480', ink: '#170b2e' } },
  R: { get name() { return t('Ember'); }, metal: ['#ffd3a6', '#e2622f', '#751d10'], body: '#170806', glow: '#ff7a3d', accent: 'text-orange-200', pip: { from: '#ffb27a', to: '#cf4322', ink: '#43100a' } },
  G: { get name() { return t('Wild'); }, metal: ['#d9f5c2', '#5bab57', '#1c4c2c'], body: '#07120a', glow: '#7ee06d', accent: 'text-emerald-200', pip: { from: '#bdeb9f', to: '#3c8a45', ink: '#0c2f17' } },
  C: { get name() { return t('Colorless'); }, metal: ['#f1f5fa', '#a3adbd', '#434c5c'], body: '#0b0d12', glow: '#c9dcf2', accent: 'text-slate-100', pip: { from: '#eef1f5', to: '#8b94a3', ink: '#1c222c' } },
};

export const RARITY_META: Record<Rarity, { label: string; gem: string; glow: string; color: string }> = {
  common: { get label() { return t('Common'); }, gem: 'linear-gradient(135deg,#6b7280,#d1d5db 45%,#4b5563)', glow: '', color: '#aeb6c2' },
  uncommon: { get label() { return t('Uncommon'); }, gem: 'linear-gradient(135deg,#5f86a8,#e8f6ff 45%,#3f6482)', glow: '', color: '#a9d8f5' },
  rare: { get label() { return t('Rare'); }, gem: 'linear-gradient(135deg,#a8741a,#fff0b8 45%,#8a5a10)', glow: 'glow-rare', color: '#ffd66e' },
  mythic: { get label() { return t('Mythic'); }, gem: 'linear-gradient(135deg,#d13a1c,#ffd08a 45%,#b0217a)', glow: 'glow-mythic', color: '#ff9a56' },
};

/** Realm a card is drawn in: its color, the mana it gives, or colorless. */
export const realmOf = (card: Pick<Card, 'colors' | 'produces'>): Realm => card.colors[0] ?? card.produces ?? 'C';

/** Rares, mythics and basic lands are printed full art: the painting covers the whole card. */
export const isFullArt = (card: { rarity: Rarity; type: string }) => card.type === 'land' || card.rarity === 'rare' || card.rarity === 'mythic';
