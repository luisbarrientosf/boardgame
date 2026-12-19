import { AnimatePresence, motion, useMotionTemplate, useSpring, useTransform } from 'motion/react';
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

/**
 * Large card that tilts toward the pointer, with a glare that follows it. Transform/opacity only.
 * The pointer is measured on the static wrapper (never on the rotating card, whose box changes while it tilts),
 * tilt and glare are driven by the same smoothed values so they move together, and on leave the glare fades out
 * where it is instead of sliding back to the center.
 */
function TiltCard({ card }: { card: Card }) {
  // Smoothed pointer position in the card (0..1): tilt is bouncy, glare is critically damped
  const tx = useSpring(0.5, { stiffness: 170, damping: 20, mass: 0.6 });
  const ty = useSpring(0.5, { stiffness: 170, damping: 20, mass: 0.6 });
  const gx = useSpring(0.5, { stiffness: 260, damping: 32 });
  const gy = useSpring(0.5, { stiffness: 260, damping: 32 });
  const glareOpacity = useSpring(0, { stiffness: 200, damping: 30 });
  const rotateY = useTransform(tx, [0, 1], [-13, 13]);
  const rotateX = useTransform(ty, [0, 1], [11, -11]);
  // The hot spot overshoots the pointer a little, like a light source above the card
  const glareX = useTransform(gx, [0, 1], [-10, 110]);
  const glareY = useTransform(gy, [0, 1], [-10, 110]);
  const glare = useMotionTemplate`radial-gradient(ellipse 70% 55% at ${glareX}% ${glareY}%, rgb(255 255 255 / 0.4), rgb(255 255 255 / 0.12) 40%, transparent 70%)`;
  // A soft diagonal sheen that slides across as the card tilts
  const sheenPos = useTransform(gx, [0, 1], [0, 100]);
  const sheen = useMotionTemplate`linear-gradient(115deg, transparent 20%, rgb(255 255 255 / 0.07) ${sheenPos}%, transparent 80%)`;

  const read = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  return (
    <div
      style={{ perspective: 900 }}
      onPointerEnter={(e) => {
        const p = read(e);
        // Light appears where the pointer enters, it does not sweep in from the center
        gx.jump(p.x);
        gy.jump(p.y);
        glareOpacity.set(1);
      }}
      onPointerMove={(e) => {
        const p = read(e);
        tx.set(p.x);
        ty.set(p.y);
        gx.set(p.x);
        gy.set(p.y);
        glareOpacity.set(1);
      }}
      onPointerLeave={() => {
        tx.set(0.5);
        ty.set(0.5);
        glareOpacity.set(0);
      }}
    >
      <motion.div className="relative" style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}>
        <CardView card={card} size="xl" preview={false} hover={false} />
        <motion.div className="pointer-events-none absolute inset-0 rounded-[0.6rem] mix-blend-screen" style={{ background: glare, opacity: glareOpacity }} />
        <motion.div className="pointer-events-none absolute inset-0 rounded-[0.6rem] mix-blend-screen" style={{ background: sheen, opacity: glareOpacity }} />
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
