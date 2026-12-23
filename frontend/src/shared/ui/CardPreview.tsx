import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import type { Card } from '../api/types';
import { ABILITY_LABEL, attackLabel, attackRange, diceRange, reachText, FEET_PER_SQUARE, formatDice, PERK_LABEL, SPELL_LABEL, spellText, TERRAIN_COST, TERRAIN_META } from '../game/board';
import { CardView } from './CardView';
import { BowArrow, CardTypeIcon, Footprints, Heart, Sparkles, Sword, Swords, TerrainIcon } from './icons';
import { ManaCost } from './ManaCost';
import { Button } from './primitives';
import { TiltGlare } from './TiltGlare';
import { COLOR_META, RARITY_META } from './theme';

export interface PreviewAction {
  label: string;
  run: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'success';
}
/** Browse a set of cards (your hand) from the large view: thumbnails below, ← / → to switch. */
export interface PreviewNav {
  cards: Card[];
  index: number;
  /** Actions and note for the card at `i`, computed when it is shown */
  resolve: (i: number) => { actions: PreviewAction[]; note: string | null };
}

/** State of the token on the board when a unit's card is opened from it: its real attack right now. */
export interface PreviewLive {
  hp: number;
  /** Extra dice on its next attack: empower bonuses and its active terrain perk */
  bonus: { count: number; sides: number; why: string }[];
  /** +1 range from its terrain perk */
  rangeBonus: number;
}

interface PreviewState {
  card: Card | null;
  live: PreviewLive | null;
  actions: PreviewAction[];
  /** Discreet note, e.g. why the card cannot be played right now */
  note: string | null;
  nav: PreviewNav | null;
  open: (card: Card, actions?: PreviewAction[], note?: string | null, nav?: PreviewNav | null, live?: PreviewLive | null) => void;
  /** Show another card of the nav set */
  go: (i: number) => void;
  close: () => void;
}

export const usePreview = create<PreviewState>((set, get) => ({
  card: null,
  live: null,
  actions: [],
  note: null,
  nav: null,
  open: (card, actions = [], note = null, nav = null, live = null) => set({ card, actions, note, nav, live }),
  go: (i) => {
    const nav = get().nav;
    if (!nav || !nav.cards.length) return;
    const index = (i + nav.cards.length) % nav.cards.length;
    const { actions, note } = nav.resolve(index);
    set({ card: nav.cards[index], actions, note, nav: { ...nav, index }, live: null });
  },
  close: () => set({ card: null, actions: [], note: null, nav: null, live: null }),
}));
export const openPreview = (card: Card, actions?: PreviewAction[], note?: string | null, nav?: PreviewNav | null, live?: PreviewLive | null) =>
  usePreview.getState().open(card, actions, note, nav, live);

/** Large card that tilts toward the pointer, with a glare that follows it. */
function TiltCard({ card }: { card: Card }) {
  return (
    <TiltGlare>
      <CardView card={card} size="xl" preview={false} hover={false} />
    </TiltGlare>
  );
}

const ABILITY_HELP = {
  heal: 'Restores that many HP to this unit.',
  empower_attack: 'Adds the dice to its next attack this turn.',
  empower_move: 'Adds that many squares of movement this turn.',
} as const;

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
function CardDetails({ card, live, note, actions, close }: { card: Card; live: PreviewLive | null; note: string | null; actions: PreviewAction[]; close: () => void }) {
  const realm = COLOR_META[card.colors[0] ?? 'W'];
  const rarity = RARITY_META[card.rarity];
  const u = card.unit;
  return (
    <div className="w-[min(23rem,90vw)] space-y-4 text-[1.02rem]">
      <div>
        <h3 className="font-display text-[1.9rem] font-extrabold leading-tight" style={{ color: realm.metal[0], textShadow: `0 0 26px ${realm.glow}66` }}>
          {card.name}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 text-mist">
          <span className="h-2.5 w-2.5 rotate-45" style={{ background: rarity.gem }} aria-hidden />
          <span style={{ color: rarity.color }}>{rarity.label}</span>
          <span>{card.type === 'land' ? 'Basic land' : card.type === 'spell' ? 'Spell' : 'Creature'} of {realm.name}</span>
          {card.manaCost && <ManaCost cost={card.manaCost} s="sm" />}
        </p>
      </div>
      <div className="rule-gold rule-left" />
      {card.type === 'land' && <p>Tap it once per turn for one {realm.name} mana.</p>}
      {u && (
        <ul className="space-y-2">
          <Row icon={<Swords />} tone="text-[#ff9c8c]">
            <b>Attack {formatDice(u.attack)}</b> <span className="text-mist">{u.attack.count ? `${diceRange(u.attack).join('–')} damage` : 'fixed damage'}</span>
            {live && live.bonus.length > 0 && (
              <span className="block text-gold" data-live-attack>
                Now {attackLabel(u.attack, live.bonus)}{' '}
                <Hint>
                  {attackRange(u.attack, live.bonus).join('–')} damage: {live.bonus.map((b) => `+${b.count}d${b.sides} ${b.why}`).join(', ')}
                </Hint>
              </span>
            )}
          </Row>
          <Row icon={<Heart className="fill-current" strokeWidth={0} />} tone="text-[#8fe3ad]">
            <b>{live ? `${live.hp} of ${u.hp}` : u.hp} HP</b>
          </Row>
          <Row icon={u.range > 1 ? <BowArrow /> : <Sword />}>{reachText(u, live?.rangeBonus ?? 0)}</Row>
          <Row icon={<Footprints />}>
            Moves {u.speed / FEET_PER_SQUARE} square{u.speed > FEET_PER_SQUARE ? 's' : ''} per turn
          </Row>
          {u.ability && (
            <Row icon={<Sparkles />} tone="text-gold">
              <span className="inline-flex flex-wrap items-center gap-2">
                <b>
                  {ABILITY_LABEL[u.ability.kind]} {formatDice(u.ability.dice)}
                </b>
                <ManaCost cost={u.ability.cost} s="sm" />
              </span>
              <Hint>{ABILITY_HELP[u.ability.kind]} Once per turn.</Hint>
            </Row>
          )}
          {u.terrain && (
            <Row icon={<TerrainIcon type={u.terrain.type} />}>
              <b>{TERRAIN_META[u.terrain.type].label} native:</b> {PERK_LABEL[u.terrain.perk]}
              <Hint>
                While standing on {TERRAIN_META[u.terrain.type].label.toLowerCase()}. Entering it costs 1
                {TERRAIN_COST[u.terrain.type] > 1 ? ` instead of ${TERRAIN_COST[u.terrain.type]}` : ''}.
              </Hint>
            </Row>
          )}
        </ul>
      )}
      {card.spell && (
        <ul>
          <Row icon={<CardTypeIcon card={card} />}>
            <b>{SPELL_LABEL[card.spell.effect]}</b>
            <span className="block">{spellText(card.spell)}</span>
            {card.spell.dice && <Hint>Rolls {diceRange(card.spell.dice).join('–')}.</Hint>}
          </Row>
        </ul>
      )}
      <p className="font-book italic leading-snug text-[#b9ad94]">{card.flavor}</p>
      {note && <p className="panel-inset rounded-md px-3 py-2 text-[0.92rem] text-mist">{note}</p>}
      <div className="flex flex-wrap gap-3 pt-1">
        {actions.map((a) => (
          <Button
            key={a.label}
            variant={a.variant ?? 'primary'}
            onClick={() => {
              a.run();
              close();
            }}
          >
            {a.label}
          </Button>
        ))}
        <Button variant="ghost" onClick={close}>
          Close
        </Button>
      </div>
    </div>
  );
}

/** Large card view. Mounted once at the app root. */
export function CardPreview() {
  const { card, actions, note, nav, live, go, close } = usePreview();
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
  }, [close]);

  return (
    <AnimatePresence>
      {card && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
          className={`fixed inset-0 z-[60] grid place-items-center bg-[radial-gradient(ellipse_at_center,rgb(16_20_38/0.86),rgb(2_3_8/0.96))] p-4 backdrop-blur-md ${nav && nav.cards.length > 1 ? 'pb-36' : ''}`}
        >
          <motion.div
            initial={{ scale: 0.6, y: 40 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-8 md:flex-row md:items-center"
          >
            <div className="relative">
              <motion.div key={nav ? nav.index : 'single'} initial={nav ? { opacity: 0, x: 24 } : false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.18 }}>
                <TiltCard card={card} />
              </motion.div>
              {nav && nav.cards.length > 1 && (
                <>
                  <button
                    aria-label="Previous card"
                    onClick={() => go(nav.index - 1)}
                    className="absolute -left-12 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center btn btn-ghost rounded-full"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden />
                  </button>
                  <button
                    aria-label="Next card"
                    onClick={() => go(nav.index + 1)}
                    className="absolute -right-12 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center btn btn-ghost rounded-full"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden />
                  </button>
                </>
              )}
            </div>
            <CardDetails card={card} live={live} note={note} actions={actions} close={close} />
          </motion.div>
          {nav && nav.cards.length > 1 && (
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-x-0 bottom-2 flex justify-center gap-1.5 px-4"
              data-preview-hand
            >
              {nav.cards.map((c, i) => (
                <motion.button
                  key={i}
                  onClick={() => go(i)}
                  animate={{ y: i === nav.index ? -10 : 0, opacity: i === nav.index ? 1 : 0.55 }}
                  whileHover={{ y: -8, opacity: 1 }}
                  className={`rounded-[4.6%/3.3%] ${i === nav.index ? 'shadow-[0_0_0_2px_#ecc877,0_0_20px_rgb(236_200_119/0.6)]' : ''}`}
                  aria-label={c.name}
                >
                  <CardView card={c} size="sm" preview={false} hover={false} />
                </motion.button>
              ))}
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
