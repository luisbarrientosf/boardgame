import { AnimatePresence, motion, useAnimate } from 'motion/react';
import { memo, useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import type { Card, CardBackId } from '../api/types';
import { formatDice } from '../game/board';
import { bonusText, cardRules, cardSummary, movementOf, reachText, spellName, typeLine, type RuleLine } from '../game/cardText';
import { t } from '../i18n';
import { useProfile } from '../store/profile';
import { backArt, cardArt, cardThumb } from './art';
import { Foil } from './Foil';
import { ImpactBurst, shake, useHit } from './fx';
import { CardTypeIcon, Footprints, Heart, Reach, Swords, TerrainIcon } from './icons';
import { ManaCost } from './ManaCost';
import { openPreview } from './CardPreview';
import { COLOR_META, isFullArt, RARITY_META, realmOf } from './theme';

/**
 * Fixed sizes for pages (sm/md/lg/xl) and viewport-relative sizes for the game table (land/field/hand).
 * Only the height changes: the layout inside is measured in cqw, so it scales with the card.
 * `compact` sizes drop the rules text and enlarge the name, cost and stats; the hand keeps the rules, in large letters.
 */
export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'land' | 'field' | 'hand';
const SIZES: Record<CardSize, { box: string; compact: boolean }> = {
  xs: { box: 'h-[5.6rem]', compact: true },
  sm: { box: 'h-[7.7rem]', compact: true },
  md: { box: 'h-[14.5rem]', compact: false },
  lg: { box: 'h-[19rem]', compact: false },
  xl: { box: 'h-[min(36rem,80vh)] narrow:h-[min(36rem,50dvh,calc((100vw-2rem)*1.4))]', compact: false },
  land: { box: 'h-[clamp(2.9rem,8vh,5rem)]', compact: true },
  field: { box: 'h-[clamp(4.2rem,12.5vh,8rem)]', compact: true },
  // Its height is set by the table, which also needs it to fan the cards (GamePage)
  hand: { box: 'h-[var(--hand-h,11rem)]', compact: true },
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
  /** Cards around this one: the large preview can walk through them with the arrows */
  siblings?: Card[];
}

/** The painting. Falls back to the card's emoji while the illustration is missing. */
function Painting({ card, thumb, className = '', style }: { card: Card; thumb: boolean; className?: string; style?: CSSProperties }) {
  const [missing, setMissing] = useState(false);
  useEffect(() => setMissing(false), [card.code]);
  if (missing)
    return (
      <span className={`grid place-items-center ${className}`} style={{ background: `radial-gradient(circle at 50% 35%, ${COLOR_META[realmOf(card)].metal[2]}, #06070c 75%)`, ...style }}>
        <span className="text-[34cqw]">{card.art}</span>
      </span>
    );
  return <img src={thumb ? cardThumb(card.code) : cardArt(card.code)} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setMissing(true)} className={`object-cover ${className}`} style={style} />;
}

/** Long names shrink so they fit next to the cost (down to a readable minimum, then they are cut). */
const nameSize = (card: Card, compact: boolean) => {
  const pips = card.manaCost.replace(/^\d+/, '').length + (/^\d/.test(card.manaCost) ? 1 : 0);
  const room = compact ? 84 - pips * 11.7 : 84 - pips * 8;
  return Math.max(compact ? 5.6 : 4.1, Math.min(compact ? 7.6 : 5.7, room / (card.name.length * 0.68)));
};

/** The printed face: metal frame, painting, name plate, type line, rules and stats. */
export function CardFace({ card, size = 'md' }: { card: Card; size?: CardSize }) {
  const realm = COLOR_META[realmOf(card)];
  const rarity = RARITY_META[card.rarity];
  const { compact } = SIZES[size];
  const land = card.type === 'land';
  const full = isFullArt(card) || compact;
  const mythic = card.rarity === 'mythic' && !land;
  // The hand is where the abilities are needed: same small card, with its rules over the lower half
  const rules = size === 'hand' ? cardRules(card) : [];
  const shiny = !land && (card.rarity === 'rare' || card.rarity === 'mythic');
  const vars = { '--m1': realm.metal[0], '--m2': realm.metal[1], '--m3': realm.metal[2] } as CSSProperties;
  const text = { textShadow: '0 0.4cqw 0.8cqw rgb(0 0 0 / 0.9)' };

  return (
    <div className="card-face relative h-full w-full overflow-hidden bg-black" style={vars}>
      {/* Black border, then the realm's metal */}
      {!mythic && <div className="card-metal absolute inset-[2.6cqw] rounded-[3.4cqw]" />}
      {/* Mythics have no border at all: the painting reaches the edge of the card */}
      <div className={`absolute overflow-hidden ${mythic ? 'inset-0' : 'inset-[4cqw] rounded-[2.4cqw]'}`} style={{ background: realm.body }}>
        <Painting card={card} thumb={compact && size !== 'hand'} className="absolute inset-x-0 top-0 w-full" style={full ? { height: '100%', objectPosition: '50% 20%' } : { height: '63%', objectPosition: '50% 30%' }} />
        {/* The painting melts into the black body */}
        <div
          className="absolute inset-0"
          style={{
            background: mythic && !compact
              ? 'linear-gradient(180deg, rgb(0 0 0 / 0.42), transparent 17%, transparent 58%, rgb(3 4 8 / 0.62) 76%, rgb(3 4 8 / 0.9))'
              : rules.length
              ? 'linear-gradient(180deg, rgb(0 0 0 / 0.55), transparent 22%, transparent 26%, rgb(3 4 8 / 0.3) 42%, rgb(3 4 8 / 0.72) 58%, rgb(3 4 8 / 0.9) 74%, rgb(3 4 8 / 0.94))'
              : compact
              ? `linear-gradient(180deg, rgb(0 0 0 / 0.55), transparent 24%, transparent 58%, rgb(3 4 8 / 0.92) 88%)`
              : full
                ? `linear-gradient(180deg, rgb(0 0 0 / 0.5), transparent 20%, transparent ${land ? 68 : 46}%, rgb(3 4 8 / 0.86) ${land ? 90 : 68}%, rgb(3 4 8 / 0.95))`
                : `linear-gradient(180deg, rgb(0 0 0 / 0.45), transparent 20%, transparent 48%, ${realm.body} 63%)`,
          }}
        />
        {shiny && <Foil code={card.code} mythic={mythic} />}
        {mythic && <span className="card-hairline pointer-events-none absolute inset-0" />}

        {/* Name plate */}
        <div className={`absolute flex items-center justify-between gap-[1.5cqw] rounded-[2cqw] ${mythic ? '' : 'card-plate'} ${compact ? `h-[14cqw] pl-[3cqw] pr-[2cqw] ${mythic ? 'inset-x-[4cqw] top-[4cqw]' : 'inset-x-[1.5cqw] top-[1.5cqw]'}` : mythic ? 'inset-x-[4cqw] top-[4.4cqw] h-[11cqw] px-[2cqw]' : 'inset-x-[2cqw] top-[2cqw] h-[10.6cqw] pl-[3.4cqw] pr-[2cqw]'}`}>
          <span className={`min-w-0 truncate font-display font-bold tracking-tight text-[#fff7e4]`} style={{ ...text, fontSize: `${nameSize(card, compact)}cqw` }}>
            {card.name}
          </span>
          <span className={`flex shrink-0 leading-none ${compact ? 'text-[10.4cqw]' : 'text-[7cqw]'}`}>
            <ManaCost cost={card.manaCost} s="em" />
          </span>
        </div>

        {compact ? (
          <>
            {rules.length > 0 && <HandRules rules={rules} raised={!!card.unit} inset={mythic} />}
            {(card.unit || !rules.length) && <CompactFoot card={card} inset={mythic} />}
          </>
        ) : (
          // Mythics keep their text at the bottom, over the painting, and give it only the room it needs
          <div className={`absolute flex flex-col ${mythic ? 'inset-x-[4cqw] bottom-[4cqw]' : 'inset-x-0 bottom-0'}`} style={mythic ? undefined : { top: land ? '80%' : '58.5%' }}>
            {/* Type line with the rarity gem */}
            <div className={`flex h-[8.4cqw] shrink-0 items-center gap-[1.6cqw] rounded-[2cqw] px-[3cqw] text-[4.5cqw] font-bold text-[#f5ead2] ${mythic ? 'border-b-[0.4cqw] border-white/25' : 'card-plate mx-[2cqw]'}`} style={text}>
              <span style={{ color: realm.metal[0] }}>
                <CardTypeIcon card={card} className="h-[5cqw] w-[5cqw]" />
              </span>
              <span className="min-w-0 flex-1 truncate">{typeLine(card)}</span>
              {card.unit?.terrain && <TerrainIcon type={card.unit.terrain.type} className="h-[5cqw] w-[5cqw]" />}
              <span className="h-[4cqw] w-[4cqw] rotate-45 rounded-[0.6cqw] ring-[0.4cqw] ring-black/70" style={{ background: rarity.gem }} title={rarity.label} />
            </div>
            <div className={`flex min-h-0 flex-1 flex-col justify-center gap-[1.6cqw] ${mythic ? 'px-[3cqw] pt-[2.4cqw]' : 'px-[5cqw] pt-[1cqw]'} font-book leading-[1.16] text-[#f1e9d8] ${card.unit ? 'pb-[13.5cqw]' : 'pb-[3cqw]'}`} style={text}>
              <Rules card={card} />
            </div>
            {card.unit && <StatBar card={card} />}
          </div>
        )}
      </div>
      {shiny && <span className="sheen" />}
      <span className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ boxShadow: 'inset 0 0 0 0.5cqw rgb(255 255 255 / 0.1)' }} />
    </div>
  );
}

/** The card's text. Long texts get smaller letters, and the flavor only shows when there is room for it. */
function Rules({ card }: { card: Card }) {
  const flavor = <p className="line-clamp-3 text-[4.4cqw] italic text-[#c2b79f]">{card.flavor}</p>;
  const rules = cardRules(card);
  if (!rules.length) return flavor;
  const letters = rules.reduce((n, r) => n + (r.label?.length ?? 0) + r.text.length + 6, 0);
  // Units give the bottom of the box to their stats
  const room = card.unit ? 1 : 1.5;
  const size = letters < 70 * room ? 5 : letters < 115 * room ? 4.5 : letters < 160 * room ? 4 : 3.6;
  return (
    <>
      {rules.map((r, i) => (
        <p key={i} style={{ fontSize: `${size}cqw` }}>
          {r.cost && (
            <span className="mr-[1cqw] inline-flex translate-y-[0.12em] align-baseline">
              <ManaCost cost={r.cost} s="em" />
            </span>
          )}
          {r.label && <b>{r.label}: </b>}
          {r.text}
        </p>
      ))}
      {letters < 62 * room && (
        <>
          {!card.unit && <span className="mx-auto h-px w-2/3 shrink-0 bg-gradient-to-r from-transparent via-[var(--m2)] to-transparent" />}
          {flavor}
        </>
      )}
    </>
  );
}

const Gem = ({ tone, children }: { tone: 'atk' | 'hp' | 'plain'; children: React.ReactNode }) => (
  <span
    className="flex items-center gap-[1cqw] rounded-[1.8cqw] px-[2.4cqw] py-[0.6cqw] font-display text-[6.4cqw] font-black leading-none text-white"
    style={{
      background: tone === 'atk' ? 'linear-gradient(180deg,#c9432e,#6b150d)' : tone === 'hp' ? 'linear-gradient(180deg,#2f9b63,#0d4a2b)' : 'linear-gradient(180deg,#33405e,#141b2e)',
      boxShadow: '0 0 0 0.45cqw rgb(0 0 0 / 0.85), 0 0 0 0.9cqw var(--m2), inset 0 0.5cqw 0.6cqw rgb(255 255 255 / 0.35)',
      textShadow: '0 0.4cqw 0.6cqw rgb(0 0 0 / 0.8)',
    }}
  >
    {children}
  </span>
);

function StatBar({ card }: { card: Card }) {
  const u = card.unit!;
  const creature = card.type === 'creature';
  return (
    <div className={`absolute inset-x-[3cqw] bottom-[2.6cqw] flex items-center ${creature ? 'justify-between' : 'justify-end'}`}>
      {creature && (
        <>
          <Gem tone="atk">
            <Swords className="h-[5.4cqw] w-[5.4cqw]" strokeWidth={2.4} /> {formatDice(u.attack)}
          </Gem>
          <span className="flex items-center gap-[2.4cqw] font-display text-[5.2cqw] font-bold text-[#dfe6f5]">
            <span className="flex items-center gap-[0.8cqw]" title={`${t('Movement')}: ${movementOf(card)}`}>
              <Footprints className="h-[5cqw] w-[5cqw]" strokeWidth={2.2} />
              {movementOf(card)}
            </span>
            <span title={`${t('Range')}: ${reachText(u)}`}>
              <Reach unit={u} />
            </span>
          </span>
        </>
      )}
      <Gem tone="hp">
        <Heart className="h-[5.2cqw] w-[5.2cqw] fill-current" strokeWidth={0} /> {u.hp}
      </Gem>
    </div>
  );
}

/** Rules on a card of the hand: the largest letters that fit over the lower half of the painting. */
function HandRules({ rules, raised, inset }: { rules: RuleLine[]; raised: boolean; inset: boolean }) {
  const letters = rules.reduce((n, r) => n + (r.label?.length ?? 0) + r.text.length + (r.cost ? 5 : 0), 0) + rules.length * 6;
  const size = letters < 48 ? 9 : letters < 80 ? 8.2 : letters < 125 ? 7.4 : letters < 170 ? 6.6 : 5.8;
  return (
    <div
      data-hand-rules
      className={`absolute flex flex-col gap-[1.4cqw] font-sans font-medium leading-[1.08] text-[#f7f0e0] ${inset ? 'inset-x-[6.5cqw]' : 'inset-x-[4cqw]'} ${raised ? (inset ? 'bottom-[25cqw]' : 'bottom-[22cqw]') : inset ? 'bottom-[8cqw]' : 'bottom-[6cqw]'}`}
      style={{ fontSize: `${size}cqw`, textShadow: '0 0.5cqw 1cqw #000, 0 0 2cqw #000' }}
    >
      {rules.map((r, i) => (
        <p key={i}>
          {r.cost && (
            <span className="mr-[1.2cqw] inline-flex translate-y-[0.14em]">
              <ManaCost cost={r.cost} s="em" />
            </span>
          )}
          {r.label && <b className="font-extrabold">{r.label}: </b>}
          {r.text}
        </p>
      ))}
    </div>
  );
}

/** Bottom of a small card: big attack / HP numbers, or what the spell does. */
function CompactFoot({ card, inset }: { card: Card; inset: boolean }) {
  const base = `absolute ${inset ? 'inset-x-[5cqw] bottom-[5cqw]' : 'inset-x-[2.5cqw] bottom-[2.5cqw]'} flex items-center font-display font-black leading-none text-white`;
  const shadow = { textShadow: '0 0.6cqw 1.2cqw #000, 0 0 2.4cqw #000' };
  if (card.unit)
    return (
      <div className={`${base} justify-between text-[11.5cqw]`} style={shadow}>
        {card.type === 'creature' ? (
          <span className="flex items-center gap-[1.4cqw] rounded-[2.4cqw] bg-[#7d1b11]/90 px-[2.4cqw] py-[1.4cqw] ring-[0.7cqw] ring-[var(--m2)]">
            <Swords className="h-[9cqw] w-[9cqw]" strokeWidth={2.6} />
            {formatDice(card.unit.attack)}
          </span>
        ) : (
          <CardTypeIcon card={card} className="h-[12cqw] w-[12cqw] text-[var(--m1)]" />
        )}
        <span className="flex items-center gap-[1.4cqw] rounded-[2.4cqw] bg-[#12613a]/90 px-[2.4cqw] py-[1.4cqw] ring-[0.7cqw] ring-[var(--m2)]">
          <Heart className="h-[8.6cqw] w-[8.6cqw] fill-current" strokeWidth={0} />
          {card.unit.hp}
        </span>
      </div>
    );
  // Weapons show their main bonus, spells what they do
  const bonus = card.weapon && (['attack', 'speed', 'hp', 'range', 'guard'] as const).find((b) => card.weapon![b]);
  return (
    <div className={`${base} justify-center gap-[2cqw] pb-[1.5cqw] text-[9cqw]`} style={{ ...shadow, color: 'var(--m1)' }}>
      <CardTypeIcon card={card} className="h-[11cqw] w-[11cqw]" />
      {card.spell && (
        <span>
          {spellName(card.spell.effect)} {card.spell.dice ? formatDice(card.spell.dice) : (card.spell.amount ?? '')}
        </span>
      )}
      {bonus && <span>{bonusText(bonus, card.weapon![bonus]!)}</span>}
    </div>
  );
}

/** A card with its game behaviour: hover, tap rotation, damage juice, highlight and preview on click. */
export const CardView = memo(function CardView({ card, size = 'md', tapped, damage, dimmed, highlight, badge, iid, onClick, preview = true, hover = true, title, siblings }: Props) {
  const show = () => openPreview(card, { siblings });
  const click = onClick ?? (preview ? show : undefined);
  const contextMenu = (e: MouseEvent) => {
    e.preventDefault();
    show();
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
      onKeyDown={click ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), click()) : undefined}
      onContextMenu={contextMenu}
      title={title ?? cardSummary(card)}
      animate={{ rotate: tapped ? 90 : 0, opacity: dimmed ? 0.4 : 1 }}
      whileHover={click && hover ? { y: -8, scale: 1.05 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className={`relative aspect-[5/7] min-w-0 shrink-0 select-none ${SIZES[size].box} ${click ? 'cursor-pointer' : ''} ${highlight === 'playable' ? 'glow-playable' : ''}`}
    >
      <div ref={scope} className={`relative h-full w-full rounded-[4.6%/3.3%] shadow-[0_8px_20px_-6px_rgb(0_0_0/0.9)] ${highlight && highlight !== 'playable' ? RING[highlight] : ''}`}>
        <CardFace card={card} size={size} />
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

/** Back of a card. Without `design` it is the one the player chose in the profile. */
export function CardBack({ size = 'sm', design, className = '' }: { size?: CardSize; design?: CardBackId; className?: string }) {
  const own = useProfile((s) => s.cosmetics.cardBack);
  return (
    <div className={`relative aspect-[5/7] min-w-0 shrink-0 overflow-hidden rounded-[4.6%/3.3%] bg-black shadow-[0_8px_20px_-6px_rgb(0_0_0/0.9)] ${SIZES[size].box} ${className}`}>
      <img src={backArt(design ?? own)} alt="" draggable={false} className="absolute inset-[3%] h-[94%] w-[94%] rounded-[3%/2.2%] object-cover" />
    </div>
  );
}
