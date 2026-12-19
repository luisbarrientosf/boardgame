import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { create } from 'zustand';
import type { Card } from '../api/types';
import { ABILITY_LABEL, attackLabel, attackRange, diceRange, reachText, FEET_PER_SQUARE, formatDice, PERK_LABEL, SPELL_LABEL, spellText, TERRAIN_COST, TERRAIN_META } from '../game/board';
import { CardView } from './CardView';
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
          className={`fixed inset-0 z-[60] grid place-items-center bg-black/75 p-4 backdrop-blur-sm ${nav && nav.cards.length > 1 ? 'pb-36' : ''}`}
        >
          <motion.div
            initial={{ scale: 0.6, y: 40 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-5 md:flex-row md:items-start"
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
                    className="absolute -left-12 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-neutral-900/90 text-xl text-neutral-200 ring-1 ring-neutral-700 hover:bg-neutral-800"
                  >
                    ‹
                  </button>
                  <button
                    aria-label="Next card"
                    onClick={() => go(nav.index + 1)}
                    className="absolute -right-12 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-neutral-900/90 text-xl text-neutral-200 ring-1 ring-neutral-700 hover:bg-neutral-800"
                  >
                    ›
                  </button>
                </>
              )}
            </div>
            <div className="max-w-xs space-y-3 text-sm text-neutral-300">
              <h3 className={`font-display text-2xl ${COLOR_META[card.colors[0] ?? 'W'].accent}`}>{card.name}</h3>
              <p className="text-neutral-400">
                {card.type === 'land' ? `Basic land · taps for {${card.produces}}` : `${card.type === 'spell' ? 'Spell' : 'Creature'} · mana value ${card.manaValue}`}
              </p>
              {card.unit && (
                <ul className="space-y-1 rounded-lg border border-neutral-800 bg-neutral-900/70 p-3">
                  <li className="text-red-300">
                    ⚔️ Attack {formatDice(card.unit.attack)}{' '}
                    <span className="text-neutral-500">
                      {card.unit.attack.count ? `(${diceRange(card.unit.attack).join('–')} damage)` : '(fixed damage)'}
                    </span>
                    {live && live.bonus.length > 0 && (
                      <span className="block text-amber-300" data-live-attack>
                        Now: ⚔ {attackLabel(card.unit.attack, live.bonus)}{' '}
                        <span className="text-neutral-500">({attackRange(card.unit.attack, live.bonus).join('–')} damage: {live.bonus.map((b) => `+${b.count}d${b.sides} ${b.why}`).join(', ')})</span>
                      </span>
                    )}
                  </li>
                  <li>{card.unit.range > 1 ? '🏹' : '🗡️'} {reachText(card.unit, live?.rangeBonus ?? 0)}</li>
                  <li>👣 Speed {card.unit.speed} ft ({card.unit.speed / FEET_PER_SQUARE} squares)</li>
                  <li className="text-emerald-300">♥ {live ? `${live.hp}/${card.unit.hp}` : card.unit.hp} HP</li>
                  {card.unit.ability && (
                    <li className="text-amber-200">
                      ✦ {ABILITY_LABEL[card.unit.ability.kind]} {formatDice(card.unit.ability.dice)} for {card.unit.ability.cost}
                      <span className="block text-xs text-neutral-500">{ABILITY_HELP[card.unit.ability.kind]} Once per turn.</span>
                    </li>
                  )}
                  {card.unit.terrain && (
                    <li className="text-lime-300">
                      {TERRAIN_META[card.unit.terrain.type].icon} {TERRAIN_META[card.unit.terrain.type].label} native: {PERK_LABEL[card.unit.terrain.perk]}
                      <span className="block text-xs text-neutral-500">
                        While standing on {TERRAIN_META[card.unit.terrain.type].label.toLowerCase()}. Entering it costs 1 (others pay {TERRAIN_COST[card.unit.terrain.type]}).
                      </span>
                    </li>
                  )}
                </ul>
              )}
              {card.spell && (
                <div className="space-y-1 rounded-lg border border-violet-900/70 bg-violet-950/40 p-3">
                  <p className="font-semibold text-violet-200">✦ {SPELL_LABEL[card.spell.effect]}</p>
                  <p>{spellText(card.spell)}</p>
                  {card.spell.dice && <p className="text-xs text-neutral-500">Rolls {diceRange(card.spell.dice).join('–')}.</p>}
                </div>
              )}
              <p className="text-neutral-400">{RARITY_META[card.rarity].label} · {COLOR_META[card.colors[0] ?? 'W'].name}</p>
              <p className="italic text-neutral-500">“{card.flavor}”</p>
              {note && <p className="text-xs text-neutral-500">ⓘ {note}</p>}
              <div className="flex flex-wrap gap-2 pt-2">
                {actions.map((a) => (
                  <Button key={a.label} variant={a.variant ?? 'primary'} onClick={() => { a.run(); close(); }}>
                    {a.label}
                  </Button>
                ))}
                <Button variant="ghost" onClick={close}>Close</Button>
              </div>
            </div>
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
                  className={`rounded-[0.6rem] ${i === nav.index ? 'ring-2 ring-amber-200 shadow-[0_0_16px_rgb(253_230_138/0.5)]' : ''}`}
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
