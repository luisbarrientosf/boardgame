import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { create } from 'zustand';
import type { Card } from '../api/types';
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
  open: (card: Card, actions?: PreviewAction[]) => void;
  close: () => void;
}

export const usePreview = create<PreviewState>((set) => ({
  card: null,
  actions: [],
  open: (card, actions = []) => set({ card, actions }),
  close: () => set({ card: null, actions: [] }),
}));
export const openPreview = (card: Card, actions?: PreviewAction[]) => usePreview.getState().open(card, actions);

/** Large card view. Mounted once at the app root. */
export function CardPreview() {
  const { card, actions, close } = usePreview();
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
            <CardView card={card} size="xl" preview={false} hover={false} />
            <div className="max-w-xs space-y-3 text-sm text-neutral-300">
              <h3 className={`font-display text-2xl ${COLOR_META[card.colors[0] ?? 'W'].accent}`}>{card.name}</h3>
              <p className="text-neutral-400">
                {card.type === 'land' ? `Basic land · taps for {${card.produces}}` : `Creature · ${card.power}/${card.toughness} · mana value ${card.manaValue}`}
              </p>
              <p className="text-neutral-400">{RARITY_META[card.rarity].label} · {COLOR_META[card.colors[0] ?? 'W'].name}</p>
              <p className="italic text-neutral-500">“{card.flavor}”</p>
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
