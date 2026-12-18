import type { Color, Rarity } from '../api/types';

/** Sober palette: black card bodies, color only as accent (border, art tint, pips). */
export const COLOR_META: Record<Color, { name: string; border: string; art: string; accent: string; pip: string; frame: string }> = {
  W: { name: 'Dawn', border: 'border-amber-200/70', art: 'from-amber-200/30 via-amber-100/5', accent: 'text-amber-100', pip: 'bg-amber-100 text-amber-950', frame: 'from-amber-100 to-amber-300' },
  U: { name: 'Tide', border: 'border-sky-400/70', art: 'from-sky-500/35 via-sky-400/5', accent: 'text-sky-200', pip: 'bg-sky-400 text-sky-950', frame: 'from-sky-300 to-blue-500' },
  B: { name: 'Dusk', border: 'border-violet-400/60', art: 'from-violet-500/35 via-violet-400/5', accent: 'text-violet-200', pip: 'bg-zinc-600 text-zinc-50', frame: 'from-zinc-400 to-violet-600' },
  R: { name: 'Ember', border: 'border-red-500/70', art: 'from-red-500/35 via-orange-400/5', accent: 'text-red-200', pip: 'bg-red-500 text-red-50', frame: 'from-orange-400 to-red-600' },
  G: { name: 'Wild', border: 'border-emerald-500/70', art: 'from-emerald-500/35 via-lime-400/5', accent: 'text-emerald-200', pip: 'bg-emerald-500 text-emerald-950', frame: 'from-emerald-400 to-green-600' },
};

export const RARITY_META: Record<Rarity, { label: string; gem: string; shine: string; glow: string }> = {
  common: { label: 'Common', gem: 'bg-neutral-400', shine: '', glow: '' },
  uncommon: { label: 'Uncommon', gem: 'bg-slate-200', shine: '', glow: '' },
  rare: { label: 'Rare', gem: 'bg-amber-400', shine: 'shine-rare', glow: 'glow-rare' },
  mythic: { label: 'Mythic', gem: 'bg-orange-500', shine: 'shine-mythic', glow: 'glow-mythic' },
};
