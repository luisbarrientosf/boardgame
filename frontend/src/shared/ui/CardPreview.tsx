import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { create } from 'zustand';
import type { Card } from '../api/types';
import { ABILITY_LABEL, diceRange, FEET_PER_SQUARE, formatDice } from '../game/board';
import { CardView } from './CardView';
import { Button } from './primitives';
import { COLOR_META, RARITY_META } from './theme';

export interface PreviewAction {
  label: string;
  run: () => void;
  variant?: 'primary' | 'ghost' | 'danger' | 'success';
}
interface PreviewState {
  card: Card | null;
  actions: PreviewAction[];
  /** Discreet note, e.g. why the card cannot be played right now */
  note: string | null;
  open: (card: Card, actions?: PreviewAction[], note?: string | null) => void;
  close: () => void;
}

export const usePreview = create<PreviewState>((set) => ({
  card: null,
  actions: [],
  note: null,
  open: (card, actions = [], note = null) => set({ card, actions, note }),
  close: () => set({ card: null, actions: [], note: null }),
}));
export const openPreview = (card: Card, actions?: PreviewAction[], note?: string | null) => usePreview.getState().open(card, actions, note);

/** Large card that tilts toward the pointer, with a glare that follows it. Transform/opacity only. */
function TiltCard({ card }: { card: Card }) {
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 220, damping: 18 };
  const rotateY = useSpring(useTransform(px, [0, 1], [-14, 14]), spring);
  const rotateX = useSpring(useTransform(py, [0, 1], [12, -12]), spring);
  const glareX = useTransform(px, [0, 1], [0, 100]);
  const glareY = useTransform(py, [0, 1], [0, 100]);
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgb(255 255 255 / 0.38), rgb(255 255 255 / 0.08) 35%, transparent 60%)`;
  const glareOpacity = useSpring(0, spring);
  return (
    <div style={{ perspective: 900 }}>
      <motion.div
        className="relative"
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          px.set((e.clientX - r.left) / r.width);
          py.set((e.clientY - r.top) / r.height);
          glareOpacity.set(1);
        }}
        onPointerLeave={() => {
          px.set(0.5);
          py.set(0.5);
          glareOpacity.set(0);
        }}
      >
        <CardView card={card} size="xl" preview={false} hover={false} />
        <motion.div className="pointer-events-none absolute inset-0 rounded-[0.6rem] mix-blend-screen" style={{ background: glare, opacity: glareOpacity }} />
      </motion.div>
    </div>
  );
}

const ABILITY_HELP = {
  heal: 'Restores that many HP to this unit.',
  empower_attack: 'Adds the dice to its next attack this turn.',
  empower_move: 'Adds that many squares of movement this turn.',
} as const;

/** Large card view. Mounted once at the app root. */
export function CardPreview() {
  const { card, actions, note, close } = usePreview();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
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
          className="fixed inset-0 z-[60] grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.6, y: 40 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-5 md:flex-row md:items-start"
          >
            <TiltCard card={card} />
            <div className="max-w-xs space-y-3 text-sm text-neutral-300">
              <h3 className={`font-display text-2xl ${COLOR_META[card.colors[0] ?? 'W'].accent}`}>{card.name}</h3>
              <p className="text-neutral-400">
                {card.type === 'land' ? `Basic land · taps for {${card.produces}}` : `Creature · mana value ${card.manaValue}`}
              </p>
              {card.unit && (
                <ul className="space-y-1 rounded-lg border border-neutral-800 bg-neutral-900/70 p-3">
                  <li className="text-red-300">⚔️ Attack {formatDice(card.unit.attack)} <span className="text-neutral-500">({diceRange(card.unit.attack).join('–')} damage)</span></li>
                  <li>{card.unit.range > 1 ? `🏹 Ranged: ${card.unit.range} squares in a straight line` : '🗡️ Melee: adjacent squares'}</li>
                  <li>👣 Speed {card.unit.speed} ft ({card.unit.speed / FEET_PER_SQUARE} squares)</li>
                  <li className="text-emerald-300">♥ {card.unit.hp} HP</li>
                  {card.unit.ability && (
                    <li className="text-amber-200">
                      ✦ {ABILITY_LABEL[card.unit.ability.kind]} {formatDice(card.unit.ability.dice)} for {card.unit.ability.cost}
                      <span className="block text-xs text-neutral-500">{ABILITY_HELP[card.unit.ability.kind]} Once per turn.</span>
                    </li>
                  )}
                </ul>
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
        </motion.div>
      )}
    </AnimatePresence>
  );
}
