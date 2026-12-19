import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api } from '../../shared/api/http';
import type { Card } from '../../shared/api/types';
import { CardBack, CardView } from '../../shared/ui/CardView';
import { Button } from '../../shared/ui/primitives';
import { TiltGlare } from '../../shared/ui/TiltGlare';
import { RARITY_META } from '../../shared/ui/theme';
import { toast } from '../../shared/ui/toast';
import { PackArt } from './StorePage';

const RARITY_ORDER = { common: 0, uncommon: 1, rare: 2, mythic: 3 };

/** 3D flip card: front/back faces with backface-visibility, rotated via transform only. */
function FlipCard({ card, isNew, revealed, onReveal, delay }: { card: Card; isNew: boolean; revealed: boolean; onReveal: () => void; delay: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: -80, scale: 0.5 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay, type: 'spring', stiffness: 260, damping: 22 }}>
      {/* Tilt + pointer glare on the whole card, face down and face up */}
      <TiltGlare tilt={0.8}>
        <motion.div className="preserve-3d relative" animate={{ rotateY: revealed ? 180 : 0 }} transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }} onClick={onReveal}>
          <div className="backface-hidden cursor-pointer">
            <div className={`relative rounded-[0.6rem] ${RARITY_META[card.rarity].glow}`}>
              <CardBack size="md" />
            </div>
          </div>
          <div className="backface-hidden absolute inset-0" style={{ transform: 'rotateY(180deg)' }}>
            <CardView card={card} size="md" hover={false} />
            {/* First copy of a card the player did not own before */}
            {isNew && revealed && (
              <motion.span
                initial={{ opacity: 0, scale: 0.3, rotate: -18 }}
                animate={{ opacity: 1, scale: 1, rotate: -8 }}
                transition={{ delay: 0.35, type: 'spring', stiffness: 420, damping: 16 }}
                className="pointer-events-none absolute -left-2 top-[17%] z-10 rounded-md bg-gradient-to-b from-amber-300 to-amber-500 px-1.5 py-0.5 font-display text-[0.7rem] font-extrabold tracking-wider text-neutral-950 shadow-lg shadow-black/60 ring-1 ring-amber-100"
              >
                NEW
              </motion.span>
            )}
          </div>
        </motion.div>
      </TiltGlare>
      {revealed && card.rarity !== 'common' && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-center text-xs font-bold uppercase tracking-wider text-amber-300">
          {RARITY_META[card.rarity].label}!
        </motion.p>
      )}
    </motion.div>
  );
}

export function PackOpeningPage() {
  const { packId } = useParams();
  const navigate = useNavigate();
  const [cards, setCards] = useState<{ card: Card; isNew: boolean }[] | null>(null);
  const [stage, setStage] = useState<'sealed' | 'tearing' | 'open'>('sealed');
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const requested = useRef(false);
  const [packType, setPackType] = useState('genesis-booster');

  async function open() {
    if (requested.current) return;
    requested.current = true;
    setStage('tearing');
    try {
      const [{ cards, newCards }] = await Promise.all([api.openPack(packId!), new Promise((r) => setTimeout(r, 900))]);
      setCards(cards.map((card, i) => ({ card, isNew: !!newCards?.[i] })).sort((a, b) => RARITY_ORDER[a.card.rarity] - RARITY_ORDER[b.card.rarity]));
      setStage('open');
    } catch (err) {
      toast((err as Error).message, 'error');
      navigate('/store');
    }
  }

  useEffect(() => {
    if (!packId) return void navigate('/store');
    api.myPacks().then((packs) => {
      const pack = packs.find((p) => p.id === packId);
      if (pack) setPackType(pack.packType);
    });
  }, [packId, navigate]);

  const revealAll = () => setRevealed(new Set(cards?.map((_, i) => i)));
  const allRevealed = cards && revealed.size === cards.length;

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center">
      {stage !== 'open' ? (
        <motion.button
          onClick={open}
          animate={stage === 'tearing' ? { rotate: [0, -4, 4, -6, 6, 0], scale: [1, 1.05, 1.1, 1.15, 1.3], opacity: [1, 1, 1, 1, 0] } : { y: [0, -10, 0] }}
          transition={stage === 'tearing' ? { duration: 0.9 } : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          className="relative"
        >
          <PackArt type={packType} className="h-72 w-52" />
          {stage === 'sealed' && <p className="mt-6 animate-pulse text-center font-display tracking-widest text-gold">CLICK TO OPEN</p>}
        </motion.button>
      ) : (
        <>
          <div className="flex max-w-5xl flex-wrap justify-center gap-4">
            {cards!.map(({ card, isNew }, i) => (
              <FlipCard key={i} card={card} isNew={isNew} delay={i * 0.06} revealed={revealed.has(i)} onReveal={() => setRevealed((r) => new Set(r).add(i))} />
            ))}
          </div>
          <div className="mt-10 flex gap-3">
            {!allRevealed && <Button onClick={revealAll}>Reveal all</Button>}
            <Button variant="ghost" onClick={() => navigate('/store')}>Back to store</Button>
            <Button variant="ghost" onClick={() => navigate('/cards')}>My cards</Button>
          </div>
        </>
      )}
    </div>
  );
}
