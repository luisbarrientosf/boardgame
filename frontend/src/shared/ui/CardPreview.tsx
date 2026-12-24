import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import type { Card, CardInstance } from '../api/types';
import { attackLabel, diceRange, formatDice, liveBonusDice, rangeText, TERRAIN_COST, unitDamage } from '../game/board';
import { bonusText, cardRules, movementOf, reachText, terrainName, typeLine } from '../game/cardText';
import { t } from '../i18n';
import { useCatalog } from '../store/catalog';
import { CardView } from './CardView';
import { Axe, BowArrow, CardTypeIcon, Footprints, Heart, RULE_ICON, Sword, Swords, TerrainIcon } from './icons';
import { ManaCost } from './ManaCost';
import { Button } from './primitives';
import { TiltGlare } from './TiltGlare';
import { COLOR_META, RARITY_META, realmOf } from './theme';

export interface PreviewAction {
  label: string;
  run: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'success';
}
interface Shown {
  actions: PreviewAction[];
  /** Discreet note, e.g. why the card cannot be played right now */
  note: string | null;
  /** The token on the board, when the card is one: its real numbers right now */
  unit?: CardInstance | null;
}
/** Browse a set of cards from the large view: buttons, ← / → and thumbnails below. */
export interface PreviewNav {
  cards: Card[];
  index: number;
  /** Actions, note and token of the card at `i`, computed when it is shown */
  resolve?: (i: number) => Shown;
}
interface PreviewState extends Shown {
  card: Card | null;
  nav: PreviewNav | null;
  /** Show another card of the nav set */
  go: (i: number) => void;
  close: () => void;
}

const EMPTY = { actions: [], note: null, unit: null };
export const usePreview = create<PreviewState>((set, get) => ({
  card: null,
  nav: null,
  ...EMPTY,
  go: (i) => {
    const nav = get().nav;
    if (!nav?.cards.length) return;
    const index = (i + nav.cards.length) % nav.cards.length;
    set({ card: nav.cards[index], nav: { ...nav, index }, ...EMPTY, ...nav.resolve?.(index) });
  },
  close: () => set({ card: null, nav: null, ...EMPTY }),
}));

/** Opens the large view of one card. With `siblings` (the cards shown around it) the player can walk through them. */
export function openPreview(card: Card, { siblings, ...shown }: Partial<Shown> & { siblings?: Card[] } = {}) {
  const index = siblings ? siblings.findIndex((c) => c.code === card.code) : -1;
  usePreview.setState({ card, ...EMPTY, ...shown, nav: siblings && index >= 0 ? { cards: siblings, index } : null });
}
/** Opens the large view of a set of cards at one of them. */
export function openPreviewSet(nav: PreviewNav) {
  usePreview.setState({ nav });
  usePreview.getState().go(nav.index);
}

/** Large card that tilts toward the pointer, with a glare that follows it. */
function TiltCard({ card }: { card: Card }) {
  return (
    <TiltGlare>
      <CardView card={card} size="xl" preview={false} hover={false} />
    </TiltGlare>
  );
}

function Row({ icon, children, tone = 'text-parchment' }: { icon: ReactNode; children: ReactNode; tone?: string }) {
  return (
    <li className={`flex gap-3 ${tone}`}>
      <span className="mt-[0.2em] shrink-0 [&_svg]:h-[1.1em] [&_svg]:w-[1.1em]">{icon}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}
const Hint = ({ children }: { children: ReactNode }) => <span className="block text-[0.86rem] leading-snug text-mist">{children}</span>;

/** Everything the card does, in words, next to the large card. */
function CardDetails({ card, unit, note, actions, close }: { card: Card; unit?: CardInstance | null; note: string | null; actions: PreviewAction[]; close: () => void }) {
  const cards = useCatalog((s) => s.cards);
  const realm = COLOR_META[realmOf(card)];
  const rarity = RARITY_META[card.rarity];
  const u = card.unit;
  const live = unit?.live;
  const now = u && unit ? attackLabel(u.attack, liveBonusDice(unit), live?.attack) : null;
  const printed = u && attackLabel(u.attack);
  const weapon = unit?.weapon && cards[unit.weapon.code];
  return (
    <div className="flex w-[min(23rem,90vw)] flex-col gap-4 text-[1.02rem] short:max-h-[calc(100dvh-2rem)] short:w-[min(23rem,calc(100vw-60dvh-12rem))] short:gap-3 short:overflow-y-auto short:py-1">
      <div className="narrow:-order-2 short:-order-2">
        <h3 className="font-display text-[1.9rem] font-extrabold leading-tight" style={{ color: realm.metal[0], textShadow: `0 0 26px ${realm.glow}66` }}>
          {card.name}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 text-mist">
          <span className="h-2.5 w-2.5 rotate-45" style={{ background: rarity.gem }} aria-hidden />
          <span style={{ color: rarity.color }}>{rarity.label}</span>
          <span>{typeLine(card)}</span>
          <span>{realm.name}</span>
          {card.manaCost && <ManaCost cost={card.manaCost} s="sm" />}
        </p>
      </div>
      <div className="rule-gold rule-left" />
      {card.type === 'land' && <p>{t('Tap it once per turn for one {color} mana.', { color: realm.name })}</p>}
      <ul className="space-y-2">
        {u && card.type === 'creature' && (
          <>
            <Row icon={<Swords />} tone="text-[#ff9c8c]">
              <b>
                {t('Attack')}: {formatDice(u.attack)}
              </b>{' '}
              {u.attack.count > 0 && <span className="text-mist">{t('{n} damage', { n: rangeText(diceRange(u.attack)) })}</span>}
              {unit && now !== printed && (
                <span className="block text-gold" data-live-attack>
                  {t('Now')}: {now} <span className="text-mist">{t('{n} damage', { n: rangeText(unitDamage(card, unit)) })}</span>
                </span>
              )}
            </Row>
          </>
        )}
        {u && (
          <Row icon={<Heart className="fill-current" strokeWidth={0} />} tone="text-[#8fe3ad]">
            <b>
              {t('HP')}: {unit ? t('{hp} of {max}', { hp: unit.hp, max: live?.maxHp ?? u.hp }) : u.hp}
            </b>
          </Row>
        )}
        {u && card.type === 'creature' && (
          <>
            <Row icon={<Footprints />}>
              {t('Movement')}: {live?.speed ?? movementOf(card)}
            </Row>
            <Row icon={(live?.range ?? u.range) > 1 ? <BowArrow /> : <Sword />}>
              {t('Range')}: {reachText(u, live?.range)}
            </Row>
          </>
        )}
        {cardRules(card).map((r, i) => {
          const Icon = RULE_ICON[r.id];
          return (
            <Row key={i} icon={r.id === 'terrain' ? <TerrainIcon type={u!.terrain!.type} /> : r.id === 'spell' ? <CardTypeIcon card={card} /> : <Icon />} tone={r.id === 'terrain' ? undefined : 'text-gold'}>
              {r.cost && (
                <span className="mr-1.5 inline-flex translate-y-[0.15em]">
                  <ManaCost cost={r.cost} s="em" />
                </span>
              )}
              {r.label && <b>{r.label}: </b>}
              {r.text}
              {r.id === 'ability' && <Hint>{t('Once per turn.')}</Hint>}
              {r.id === 'terrain' && TERRAIN_COST[u!.terrain!.type] > 1 && (
                <Hint>{t('Entering {terrain} costs it 1 movement instead of {n}.', { terrain: terrainName(u!.terrain!.type).toLowerCase(), n: TERRAIN_COST[u!.terrain!.type] })}</Hint>
              )}
            </Row>
          );
        })}
        {weapon && (
          <Row icon={<Axe />} tone="text-[#ffd9a0]">
            <b>{weapon.name}: </b>
            {live!.sources.filter((s) => s.kind === 'weapon').map((s) => bonusText(s.bonus, s.amount)).join(', ')}
          </Row>
        )}
      </ul>
      <p className="font-book italic leading-snug text-[#b9ad94]">{card.flavor}</p>
      {note && <p className="panel-inset rounded-md px-3 py-2 text-[0.92rem] text-mist">{note}</p>}
      {/* On phones the buttons go right under the name, in sight without scrolling */}
      <div className="flex flex-wrap gap-3 pt-1 narrow:-order-1 short:-order-1">
        {actions.map((a) => (
          <Button
            key={a.label}
            variant={a.variant ?? 'primary'}
            onClick={() => {
              close();
              a.run();
            }}
          >
            {a.label}
          </Button>
        ))}
        <Button variant="ghost" onClick={close}>
          {t('Close')}
        </Button>
      </div>
    </div>
  );
}

/** Thumbnails around the current card, never more than fit in the screen. */
const STRIP = 9;
/** `!`: .btn sets its own position */
const NAV_BUTTON = 'btn btn-ghost !fixed top-[40%] z-10 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-full !p-0 md:top-1/2 narrow:top-auto narrow:bottom-3 narrow:translate-y-0';

/** Large card view. Mounted once at the app root. */
export function CardPreview() {
  const { card, actions, note, nav, unit, go, close } = usePreview();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      const n = usePreview.getState().nav;
      if (!n || !usePreview.getState().card) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(n.index + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(n.index - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, go]);
  const many = !!nav && nav.cards.length > 1;
  const first = nav ? Math.max(0, Math.min(nav.index - (STRIP >> 1), nav.cards.length - STRIP)) : 0;

  return (
    <AnimatePresence>
      {card && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
          className={`fixed inset-0 z-[60] flex overflow-y-auto overflow-x-hidden bg-[radial-gradient(ellipse_at_center,rgb(16_20_38/0.86),rgb(2_3_8/0.96))] p-4 backdrop-blur-md ${many ? 'px-20 pb-40 narrow:px-4 narrow:pb-24 short:pb-4' : ''}`}
        >
          <motion.div
            initial={{ scale: 0.6, y: 40 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="m-auto flex flex-col items-center gap-8 narrow:gap-5 md:flex-row narrow:flex-col short:flex-row short:gap-6"
          >
            <div className="relative">
              <motion.div key={nav ? nav.index : 'single'} initial={nav ? { opacity: 0, x: 24 } : false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.18 }}>
                <TiltCard card={card} />
              </motion.div>
            </div>
            <CardDetails card={card} unit={unit} note={note} actions={actions} close={close} />
          </motion.div>
          {/* Previous and next at both sides of the screen, clear of the card and its text */}
          {many && (
            <>
              <button aria-label={t('Previous card')} title={t('Previous card')} onClick={(e) => (e.stopPropagation(), go(nav.index - 1))} className={`${NAV_BUTTON} left-3 md:left-[max(1.5rem,calc(50vw-36rem))]`}>
                <ChevronLeft className="h-7 w-7" aria-hidden />
              </button>
              <button aria-label={t('Next card')} title={t('Next card')} onClick={(e) => (e.stopPropagation(), go(nav.index + 1))} className={`${NAV_BUTTON} right-3 md:right-[max(1.5rem,calc(50vw-36rem))]`}>
                <ChevronRight className="h-7 w-7" aria-hidden />
              </button>
              <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} onClick={(e) => e.stopPropagation()} className="fixed inset-x-0 bottom-2 flex flex-col items-center gap-1 px-4 narrow:bottom-0 narrow:h-20 narrow:justify-center narrow:bg-[linear-gradient(transparent,rgb(2_3_8/0.96)_45%)] short:hidden" data-preview-hand>
                <span className="flex justify-center gap-1.5 narrow:hidden">
                  {nav.cards.slice(first, first + STRIP).map((c, n) => {
                    const i = first + n;
                    const on = i === nav.index;
                    return (
                      <motion.button
                        key={i}
                        onClick={() => go(i)}
                        animate={{ y: on ? -10 : 0, opacity: on ? 1 : 0.55 }}
                        whileHover={{ y: -8, opacity: 1 }}
                        className={`rounded-[4.6%/3.3%] ${on ? 'shadow-[0_0_0_2px_#ecc877,0_0_20px_rgb(236_200_119/0.6)]' : ''}`}
                        aria-label={c.name}
                      >
                        <CardView card={c} size="sm" preview={false} hover={false} />
                      </motion.button>
                    );
                  })}
                </span>
                <span className="text-[0.8rem] tabular-nums text-mist narrow:text-base">
                  {nav.index + 1} / {nav.cards.length}
                </span>
              </motion.div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
