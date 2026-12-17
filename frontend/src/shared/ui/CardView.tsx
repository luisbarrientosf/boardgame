import { motion } from 'motion/react';
import { memo } from 'react';
import type { Card } from '../api/types';
import { ManaCost } from './ManaCost';
import { COLOR_META, RARITY_META } from './theme';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';
const SIZES: Record<CardSize, string> = {
  xs: 'w-16 h-[5.6rem] text-[7px]',
  sm: 'w-[5.5rem] h-[7.7rem] text-[8px]',
  md: 'w-32 h-[11.2rem] text-[10px]',
  lg: 'w-44 h-[15.4rem] text-xs',
};
const ART: Record<CardSize, string> = { xs: 'text-2xl', sm: 'text-3xl', md: 'text-5xl', lg: 'text-7xl' };

interface Props {
  card: Card;
  size?: CardSize;
  tapped?: boolean;
  damage?: number;
  dimmed?: boolean;
  highlight?: 'playable' | 'selected' | 'attacking' | 'blocking' | 'target' | null;
  badge?: string;
  layoutId?: string;
  onClick?: () => void;
  title?: string;
}

const RING = {
  playable: 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgb(52_211_153/0.6)]',
  selected: 'ring-2 ring-gold shadow-[0_0_18px_rgb(245_196_81/0.7)]',
  attacking: 'ring-2 ring-red-500 shadow-[0_0_18px_rgb(239_68_68/0.7)]',
  blocking: 'ring-2 ring-sky-400 shadow-[0_0_18px_rgb(56_189_248/0.7)]',
  target: 'ring-2 ring-fuchsia-400 animate-pulse',
};

/** Visual card. Animations use transform/opacity only (GPU-composited) for smooth 60fps. */
export const CardView = memo(function CardView({ card, size = 'md', tapped, damage, dimmed, highlight, badge, layoutId, onClick, title }: Props) {
  const color = card.colors[0] ?? 'W';
  const meta = COLOR_META[color];
  const rarity = RARITY_META[card.rarity];
  const isLand = card.type === 'land';
  return (
    <motion.button
      type="button"
      layout={layoutId ? 'position' : false}
      layoutId={layoutId}
      onClick={onClick}
      disabled={!onClick}
      title={title ?? `${card.name}${isLand ? '' : ` — ${card.power}/${card.toughness}`}`}
      animate={{ rotate: tapped ? 90 : 0, opacity: dimmed ? 0.45 : 1 }}
      whileHover={onClick ? { y: -6, scale: 1.04 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className={`relative shrink-0 select-none overflow-hidden rounded-lg bg-gradient-to-br p-[3px] text-left shadow-lg shadow-black/40 will-change-transform disabled:cursor-default ${SIZES[size]} ${meta.frame} ${highlight ? RING[highlight] : ''} ${!isLand && card.rarity !== 'common' ? rarity.glow : ''} ${card.rarity === 'mythic' ? 'foil' : ''}`}
    >
      <div className={`flex h-full flex-col rounded-md bg-gradient-to-b from-white/50 to-white/10 ${meta.text}`}>
        <div className="flex items-center justify-between gap-1 px-1 pt-0.5">
          <span className="truncate font-display font-semibold leading-tight">{card.name}</span>
          {size !== 'xs' && <ManaCost cost={card.manaCost} s="sm" />}
        </div>
        <div className="mx-1 mt-0.5 grid flex-1 place-items-center rounded bg-black/15 ring-1 ring-black/20">
          <span className={`${ART[size]} drop-shadow-md`} aria-hidden>
            {card.art}
          </span>
        </div>
        <div className="flex items-center justify-between px-1 py-0.5">
          <span className="truncate opacity-80">{isLand ? 'Basic Land' : 'Creature'}</span>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${rarity.gem}`} />
        </div>
        {(size === 'md' || size === 'lg') && <p className="mx-1 mb-1 mr-7 line-clamp-2 italic leading-snug opacity-75">{card.flavor}</p>}
        {!isLand && (
          <span className="absolute bottom-1 right-1 rounded-md bg-slate-900/90 px-1.5 py-0.5 font-bold text-white ring-1 ring-white/20">
            {card.power}/{damage ? <span className="text-red-400">{card.toughness - damage}</span> : card.toughness}
          </span>
        )}
      </div>
      {badge && <span className="absolute left-1 top-1/2 -translate-y-1/2 rounded bg-slate-950/85 px-1 py-0.5 font-bold text-white">{badge}</span>}
    </motion.button>
  );
});

export function CardBack({ size = 'sm' }: { size?: CardSize }) {
  return (
    <div className={`grid shrink-0 place-items-center rounded-lg bg-gradient-to-br from-violet-800 via-indigo-950 to-violet-900 shadow-lg ring-2 ring-amber-500/50 ${SIZES[size]}`}>
      <span className="font-display text-lg text-amber-300/80">✦</span>
    </div>
  );
}
