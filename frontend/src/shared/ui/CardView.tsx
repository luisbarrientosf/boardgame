import { AnimatePresence, motion, useAnimate } from 'motion/react';
import { memo, useEffect, type MouseEvent } from 'react';
import type { Card } from '../api/types';
import { ABILITY_LABEL, formatDice, PERK_LABEL, SPELL_LABEL, spellText, TERRAIN_META } from '../game/board';
import { ImpactBurst, shake, useHit } from './fx';
import { ManaCost } from './ManaCost';
import { openPreview } from './CardPreview';
import { COLOR_META, RARITY_META } from './theme';

/**
 * Fixed sizes for pages (sm/md/lg/xl) and viewport-relative sizes for the game table (land/field/hand),
 * so the board always fits the screen. Width comes from the 5:7 aspect ratio.
 */
export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'land' | 'field' | 'hand';
const SIZES: Record<CardSize, { box: string; text: string; art: string; pips: boolean; flavor: boolean }> = {
  xs: { box: 'h-[5.6rem]', text: 'text-[7px]', art: 'text-2xl', pips: false, flavor: false },
  sm: { box: 'h-[7.7rem]', text: 'text-[8px]', art: 'text-3xl', pips: true, flavor: false },
  md: { box: 'h-[11.2rem]', text: 'text-[10px]', art: 'text-5xl', pips: true, flavor: true },
  lg: { box: 'h-[15.4rem]', text: 'text-xs', art: 'text-7xl', pips: true, flavor: true },
  xl: { box: 'h-[min(30rem,72vh)]', text: 'text-[clamp(11px,1.9vh,16px)]', art: 'text-[clamp(4rem,14vh,8rem)]', pips: true, flavor: true },
  land: { box: 'h-[clamp(2.9rem,8vh,5rem)]', text: 'text-[clamp(5px,0.8vh,7px)]', art: 'text-[clamp(0.9rem,2.6vh,1.6rem)]', pips: false, flavor: false },
  field: { box: 'h-[clamp(4.2rem,12.5vh,8rem)]', text: 'text-[clamp(6px,1vh,8px)]', art: 'text-[clamp(1.3rem,4vh,2.4rem)]', pips: true, flavor: false },
  hand: { box: 'h-[clamp(5.4rem,17vh,10.5rem)]', text: 'text-[clamp(6px,1.15vh,9px)]', art: 'text-[clamp(1.6rem,5.4vh,3.2rem)]', pips: true, flavor: false },
};

export type Highlight = 'playable' | 'selected' | 'attacking' | 'blocking' | 'target' | null;
const RING: Record<Exclude<Highlight, null | 'playable'>, string> = {
  selected: 'ring-2 ring-amber-300',
  attacking: 'ring-2 ring-red-500',
  blocking: 'ring-2 ring-sky-400',
  target: 'ring-2 ring-fuchsia-400',
};

interface Props {
  card: Card;
  size?: CardSize;
  tapped?: boolean;
  damage?: number;
  dimmed?: boolean;
  highlight?: Highlight;
  badge?: string;
  /** Game instance id, used by the combat arrows overlay to find the element */
  iid?: string;
  /** Click handler; when absent the click opens the large preview (unless preview=false) */
  onClick?: () => void;
  preview?: boolean;
  hover?: boolean;
  title?: string;
}

/** Card with black body and color accents. Effects (glow, shine) are CSS pseudo elements animating opacity/transform only. */
export const CardView = memo(function CardView({ card, size = 'md', tapped, damage, dimmed, highlight, badge, iid, onClick, preview = true, hover = true, title }: Props) {
  const color = COLOR_META[card.colors[0] ?? 'W'];
  const rarity = RARITY_META[card.rarity];
  const s = SIZES[size];
  const isLand = card.type === 'land';
  const unit = card.unit;
  const click = onClick ?? (preview ? () => openPreview(card) : undefined);
  const contextMenu = (e: MouseEvent) => {
    e.preventDefault();
    openPreview(card);
  };
  // Damage juice: shake + red flash + floating number whenever marked damage grows
  const hit = useHit(-(damage ?? 0));
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    if (hit.id && scope.current) animate(scope.current, shake(hit.amount, 4), { duration: 0.4 });
  }, [hit, animate, scope]);

  return (
    <motion.div
      role={click ? 'button' : undefined}
      tabIndex={click ? 0 : undefined}
      data-iid={iid}
      onClick={click}
      onContextMenu={contextMenu}
      title={title ?? cardSummary(card)}
      animate={{ rotate: tapped ? 90 : 0, opacity: dimmed ? 0.4 : 1 }}
      whileHover={click && hover ? { y: -5, scale: 1.04 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className={`relative aspect-[5/7] min-w-0 shrink-0 select-none rounded-[0.6rem] will-change-transform ${s.box} ${s.text} ${click ? 'cursor-pointer' : ''} ${highlight === 'playable' ? 'glow-playable' : ''}`}
    >
      <div
        ref={scope}
        className={`relative flex h-full flex-col overflow-hidden rounded-[0.6rem] border-2 bg-neutral-950 p-[4%] text-neutral-100 shadow-lg shadow-black/60 ${highlight === 'playable' ? 'border-amber-100' : 'border-black'} ${highlight && highlight !== 'playable' ? RING[highlight] : ''} ${isLand ? '' : rarity.shine}`}
      >
        <div className="flex items-center justify-between gap-1">
          <span className={`truncate font-display font-semibold leading-tight ${color.accent}`}>{card.name}</span>
          {s.pips && <ManaCost cost={card.manaCost} s={size === 'xl' || size === 'lg' ? 'md' : 'xs'} />}
        </div>
        <div className={`mt-[4%] grid flex-1 place-items-center rounded-[0.35rem] bg-gradient-to-b to-neutral-900 ring-1 ${card.spell ? 'ring-violet-400/40' : 'ring-white/5'} ${color.art}`}>
          <span className={`${s.art} drop-shadow-[0_4px_8px_rgb(0_0_0/0.6)]`} aria-hidden>
            {card.art}
          </span>
        </div>
        <div className="mt-[3%] flex items-center justify-between text-neutral-400">
          <span className="truncate">
            {isLand ? 'Basic Land' : unit ? `👣${unit.speed}ft ${unit.range > 1 ? `🏹${unit.range}` : '🗡️'}${unit.terrain ? ` ${TERRAIN_META[unit.terrain.type].icon}` : ''}` : card.spell ? `✦ ${SPELL_LABEL[card.spell.effect]}${card.spell.dice ? ` ${formatDice(card.spell.dice)}` : ''}` : 'Creature'}
          </span>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${rarity.gem}`} />
        </div>
        {s.flavor &&
          (card.spell ? (
            <p className="mt-[2%] line-clamp-3 leading-snug text-violet-200/90">{spellText(card.spell)}</p>
          ) : unit?.ability ? (
            <p className="mr-10 mt-[2%] line-clamp-2 leading-snug text-amber-200/90">
              <b>{unit.ability.cost}:</b> {ABILITY_LABEL[unit.ability.kind]} {formatDice(unit.ability.dice)}
            </p>
          ) : (
            <p className="mr-10 mt-[2%] line-clamp-2 italic leading-snug text-neutral-500">{card.flavor}</p>
          ))}
        {!isLand && !card.spell && (
          <span className="absolute bottom-[3%] right-[4%] flex gap-[0.4em] rounded-md bg-neutral-800 px-[0.4em] py-[0.1em] font-bold ring-1 ring-white/15">
            {unit ? (
              <>
                <span className="text-red-300">{formatDice(unit.attack)}</span>
                <span className="text-emerald-300">♥{unit.hp}</span>
              </>
            ) : (
              <>
                {card.power}/{card.toughness}
              </>
            )}
          </span>
        )}
      </div>
      {hit.id > 0 && (
        <motion.span
          key={`flash-${hit.id}`}
          className="pointer-events-none absolute inset-0 z-20 rounded-[0.6rem] bg-red-500 mix-blend-screen"
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
        />
      )}
      {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={0.8} />}
      <AnimatePresence>
        {hit.id > 0 && (
          <motion.span
            key={`dmg-${hit.id}`}
            className="pointer-events-none absolute left-1/2 top-1/3 z-40 -ml-5 w-10 text-center font-display text-[clamp(1rem,3vh,1.6rem)] font-extrabold text-red-400 drop-shadow-[0_2px_4px_rgb(0_0_0/0.95)]"
            initial={{ opacity: 0, scale: 0.4, y: 0 }}
            animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.6, 1.2, 1], y: [0, -10, -22, -34] }}
            transition={{ duration: 1.2, times: [0, 0.15, 0.6, 1] }}
          >
            -{hit.amount}
          </motion.span>
        )}
      </AnimatePresence>
      {badge && <span className="absolute left-1 top-1/2 -translate-y-1/2 rounded bg-black/85 px-1 py-0.5 font-bold text-white">{badge}</span>}
    </motion.div>
  );
});

/** One-line hover summary with the stats that matter on the board (not the legacy power/toughness). */
export function cardSummary(card: Card): string {
  if (card.type === 'land') return `${card.name} — Basic land, taps for {${card.produces}}`;
  if (card.spell) return `${card.name} — Spell (${card.manaCost}): ${spellText(card.spell)}`;
  const u = card.unit;
  if (!u) return card.name;
  const parts = [`⚔ ${formatDice(u.attack)}`, `♥ ${u.hp} HP`, `👣 ${u.speed} ft`, u.range > 1 ? `🏹 range ${u.range}` : '🗡 melee'];
  if (u.ability) parts.push(`✦ ${ABILITY_LABEL[u.ability.kind]} ${formatDice(u.ability.dice)} (${u.ability.cost})`);
  if (u.terrain) parts.push(`${TERRAIN_META[u.terrain.type].icon} ${TERRAIN_META[u.terrain.type].label}: ${PERK_LABEL[u.terrain.perk]}`);
  return `${card.name} (${card.manaCost}) — ${parts.join(' · ')}`;
}

export function CardBack({ size = 'sm', className = '' }: { size?: CardSize; className?: string }) {
  return (
    <div className={`grid aspect-[5/7] min-w-0 shrink-0 place-items-center rounded-[0.6rem] border border-amber-500/40 bg-neutral-950 shadow-lg shadow-black/60 ${SIZES[size].box} ${className}`}>
      <div className="grid h-[86%] w-[82%] place-items-center rounded-[0.4rem] border border-amber-500/20 bg-[radial-gradient(circle,rgb(120_53_15/0.35),transparent_70%)]">
        <span className="font-display text-amber-400/70">✦</span>
      </div>
    </div>
  );
}
