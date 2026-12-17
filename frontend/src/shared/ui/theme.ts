import type { Color, Rarity } from '../api/types';

export const COLOR_META: Record<Color, { name: string; frame: string; pip: string; text: string }> = {
  W: { name: 'Dawn', frame: 'from-amber-100 via-yellow-50 to-amber-200', pip: 'bg-amber-100 text-amber-900', text: 'text-amber-950' },
  U: { name: 'Tide', frame: 'from-sky-300 via-sky-100 to-blue-400', pip: 'bg-sky-400 text-sky-950', text: 'text-sky-950' },
  B: { name: 'Dusk', frame: 'from-zinc-500 via-zinc-300 to-violet-500', pip: 'bg-zinc-700 text-zinc-100', text: 'text-zinc-950' },
  R: { name: 'Ember', frame: 'from-orange-400 via-red-300 to-red-500', pip: 'bg-red-500 text-red-50', text: 'text-red-950' },
  G: { name: 'Wild', frame: 'from-emerald-400 via-lime-200 to-green-500', pip: 'bg-emerald-500 text-emerald-950', text: 'text-emerald-950' },
};

export const RARITY_META: Record<Rarity, { label: string; gem: string; glow: string }> = {
  common: { label: 'Common', gem: 'bg-slate-300', glow: '' },
  uncommon: { label: 'Uncommon', gem: 'bg-cyan-300', glow: 'shadow-[0_0_18px_rgb(103_232_249/0.45)]' },
  rare: { label: 'Rare', gem: 'bg-amber-400', glow: 'shadow-[0_0_24px_rgb(251_191_36/0.6)]' },
  mythic: { label: 'Mythic', gem: 'bg-orange-500', glow: 'shadow-[0_0_32px_rgb(249_115_22/0.75)]' },
};
