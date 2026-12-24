import { Dices } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DiceRoll, GameView } from '../../shared/api/types';
import { t } from '../../shared/i18n';

/** Dice tray: tumbling dice, then the result. Re-mounts for every new roll. */
export function DiceTray({ roll, mineId, cards, game }: { roll: DiceRoll | null; mineId: string; cards: Record<string, Card>; game: GameView }) {
  const first = useRef(roll?.seq ?? 0);
  if (!roll || roll.seq === first.current) return (
      <div className="flex flex-col items-center gap-1 text-mist/60">
        <Dices className="h-7 w-7" strokeWidth={1.5} aria-hidden />
        <p className="text-[0.8rem]">{t('Dice rolls show up here')}</p>
      </div>
    );
  const unit = [...game.you.battlefield, ...game.opponent.battlefield, ...game.you.graveyard, ...game.opponent.graveyard].find((c) => c.iid === roll.iid);
  const spell = roll.spell ? cards[roll.spell] : undefined;
  const name = spell ? spell.name : unit ? cards[unit.code]?.name : t('Unit');
  const label = rollLabel(roll, spell);
  return <DiceResult key={roll.seq} roll={roll} name={name} mine={roll.playerId === mineId} label={label} />;
}

/** What a roll's total means: damage, healed HP or movement. */
export function rollLabel(roll: DiceRoll, spell?: Card): string {
  const effect = spell?.spell?.effect;
  if (roll.kind === 'heal' || roll.kind === 'mend' || effect === 'heal') return t('HP healed');
  return t(roll.kind === 'empower_move' || effect === 'haste' ? 'movement' : 'damage');
}

function DiceResult({ roll, name, mine, label }: { roll: DiceRoll; name: string; mine: boolean; label: string }) {
  const [tumbling, setTumbling] = useState(true);
  const [faces, setFaces] = useState(roll.rolls.map(() => 1));
  // Sides of each die, in rolling order ("2+1d8+2d6" gives 8, 6, 6)
  const sides = useMemo(() => [...roll.formula.matchAll(/(\d+)d(\d+)/g)].flatMap(([, n, d]) => Array<number>(Number(n)).fill(Number(d))), [roll.formula]);
  useEffect(() => {
    const spin = setInterval(() => setFaces(roll.rolls.map((_, i) => 1 + Math.floor(Math.random() * (sides[i] ?? 6)))), 60);
    const stop = setTimeout(() => {
      clearInterval(spin);
      setTumbling(false);
    }, 520);
    return () => {
      clearInterval(spin);
      clearTimeout(stop);
    };
  }, [roll, sides]);
  return (
    <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-2 text-center">
      <p className={`text-[0.85rem] font-bold ${mine ? 'text-ally' : 'text-[#ff9b90]'}`}>
        {name} · <span className="font-normal text-mist">{roll.formula}</span>
      </p>
      {roll.rolls.length > 0 && (
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {roll.base > 0 && <span className="font-display text-xl font-bold text-parchment">{roll.base}{roll.rolls.length ? ' +' : ''}</span>}
        {(tumbling ? faces : roll.rolls).map((f, i) => (
          <motion.span
            key={i}
            animate={tumbling ? { rotate: [0, 90, 180, 270, 360], y: [0, -6, 0] } : { rotate: 0, scale: [1.4, 1] }}
            transition={tumbling ? { duration: 0.5, repeat: Infinity, ease: 'linear' } : { type: 'spring', stiffness: 400, damping: 12 }}
            className="grid h-9 w-9 place-items-center rounded-lg font-display text-lg font-black text-white shadow-[0_3px_0_rgb(0_0_0/0.6),inset_0_1px_1px_rgb(255_255_255/0.6)] ring-1 ring-black/70 [text-shadow:0_1px_2px_#000]"
            style={{ background: mine ? 'linear-gradient(150deg,#8fd6ff,#2a7ab5 50%,#12395a)' : 'linear-gradient(150deg,#ffab98,#c43a2c 50%,#5d1210)' }}
          >
            {f}
          </motion.span>
        ))}
      </div>
      )}
      <AnimatePresence>
        {!tumbling && (
          <motion.p initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} className="font-display text-metal text-4xl font-black">
            {roll.total} <span className="font-sans text-sm font-bold">{label}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
