import { Dices } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, DiceRoll, GameView } from '../../shared/api/types';
import { faceImage } from '../../shared/dice/faces';
import type { DiceLook } from '../../shared/dice/skins';
import { t } from '../../shared/i18n';

interface TrayProps {
  roll: DiceRoll | null;
  mineId: string;
  cards: Record<string, Card>;
  game: GameView;
  /** Dice of each player */
  looks: { mine: DiceLook; foe: DiceLook };
}

/** Dice tray: tumbling dice, then the result. Re-mounts for every new roll. */
export function DiceTray({ roll, mineId, cards, game, looks }: TrayProps) {
  const first = useRef(roll?.seq ?? 0);
  if (!roll || roll.seq === first.current)
    return (
      <div className="flex flex-col items-center gap-1 text-mist/60">
        <Dices className="h-7 w-7" strokeWidth={1.5} aria-hidden />
        <p className="text-center text-[0.8rem]">{t('Dice rolls show up here')}</p>
      </div>
    );
  const unit = [...game.you.battlefield, ...game.opponent.battlefield, ...game.you.graveyard, ...game.opponent.graveyard].find((c) => c.iid === roll.iid);
  const spell = roll.spell ? cards[roll.spell] : undefined;
  const name = spell ? spell.name : unit ? cards[unit.code]?.name : t('Unit');
  const mine = roll.playerId === mineId;
  return <DiceResult key={roll.seq} roll={roll} name={name} mine={mine} label={rollLabel(roll, spell)} look={mine ? looks.mine : looks.foe} />;
}

/** What a roll's total means: damage, healed HP or movement. */
export function rollLabel(roll: DiceRoll, spell?: Card): string {
  const effect = spell?.spell?.effect;
  if (roll.kind === 'heal' || roll.kind === 'mend' || effect === 'heal') return t('HP healed');
  return t(roll.kind === 'empower_move' || effect === 'haste' ? 'movement' : 'damage');
}

/** Sides of each die, in rolling order ("2+1d8+2d6" gives 8, 6, 6) */
export function diceSides(roll: DiceRoll): number[] {
  const sides = [...roll.formula.matchAll(/(\d+)d(\d+)/g)].flatMap(([, n, d]) => Array<number>(Number(n)).fill(Number(d)));
  return sides.length === roll.rolls.length ? sides : roll.rolls.map(() => 6);
}

function DiceResult({ roll, name, mine, label, look }: { roll: DiceRoll; name: string; mine: boolean; label: string; look: DiceLook }) {
  const [tumbling, setTumbling] = useState(true);
  const [faces, setFaces] = useState(roll.rolls.map(() => 1));
  const sides = useMemo(() => diceSides(roll), [roll]);
  useEffect(() => {
    const spin = setInterval(() => setFaces(roll.rolls.map((_, i) => 1 + Math.floor(Math.random() * sides[i]))), 60);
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
          {roll.base > 0 && <span className="font-display text-xl font-bold text-parchment">{roll.base} +</span>}
          {(tumbling ? faces : roll.rolls).map((f, i) => (
            <motion.img
              key={i}
              src={faceImage(look, sides[i], f)}
              alt={String(f)}
              animate={tumbling ? { rotate: [0, 90, 180, 270, 360], y: [0, -6, 0] } : { rotate: 0, scale: [1.4, 1] }}
              transition={tumbling ? { duration: 0.5, repeat: Infinity, ease: 'linear' } : { type: 'spring', stiffness: 400, damping: 12 }}
              className="h-12 w-12 drop-shadow-[0_3px_3px_rgb(0_0_0/0.8)]"
            />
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
