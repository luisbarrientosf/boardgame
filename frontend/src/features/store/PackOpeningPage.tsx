import { playSfx } from '../../shared/audio/sfx';
import { motion, type Variants } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api } from '../../shared/api/http';
import type { Card, Rarity } from '../../shared/api/types';
import { CardBack, CardView } from '../../shared/ui/CardView';
import { Button } from '../../shared/ui/primitives';
import { TiltGlare } from '../../shared/ui/TiltGlare';
import { RARITY_META } from '../../shared/ui/theme';
import { toast } from '../../shared/ui/toast';
import { PackArt, packStyle, TEAR_AT } from './PackArt';
import { t } from '../../shared/i18n';

const RARITY_ORDER = { common: 0, uncommon: 1, rare: 2, mythic: 3 };
const TEAR_MS = 1500;

/** Slow rotating light rays. */
function Rays({ color, className = '' }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute rounded-full ${className}`}
      style={{
        background: `repeating-conic-gradient(from 0deg, ${color} 0deg 7deg, transparent 13deg 24deg)`,
        mask: 'radial-gradient(circle, #000 8%, transparent 68%)',
        animation: 'spin-slow 40s linear infinite',
      }}
    />
  );
}

const SPARKS = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.2;
  const d = 110 + ((i * 47) % 110);
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 3 + (i % 4) * 1.6 };
});

/** Burst behind a rare or mythic card the moment it turns. */
function RevealBurst({ rarity }: { rarity: Rarity }) {
  const { color } = RARITY_META[rarity];
  const big = rarity === 'mythic';
  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
      <motion.span initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: big ? 0.75 : 0.45, scale: 1 }} transition={{ duration: 0.7, delay: 0.25 }} className="absolute grid place-items-center">
        <Rays color={color} className={big ? 'h-[30rem] w-[30rem]' : 'h-[23rem] w-[23rem]'} />
      </motion.span>
      <motion.span
        className="absolute h-40 w-40 rounded-full"
        style={{ boxShadow: `0 0 0 3px ${color}, 0 0 40px ${color}` }}
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: big ? 4 : 3, opacity: [0, 1, 0] }}
        transition={{ duration: 0.8, delay: 0.22, ease: 'easeOut' }}
      />
      {SPARKS.slice(0, big ? 22 : 13).map((s, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ width: s.s, height: s.s, background: color, boxShadow: `0 0 10px ${color}` }}
          initial={{ x: 0, y: 0, opacity: 0 }}
          animate={{ x: s.x, y: s.y, opacity: [0, 1, 0] }}
          transition={{ duration: 0.9 + (i % 4) * 0.14, delay: 0.24, ease: [0.1, 0.8, 0.3, 1] }}
        />
      ))}
    </span>
  );
}

/** A dealt card: comes out of the pack, waits face down with a hint of its rarity, turns in 3D. */
function FlipCard({ card, siblings, isNew, revealed, onReveal, index, total }: { card: Card; siblings: Card[]; isNew: boolean; revealed: boolean; onReveal: () => void; index: number; total: number }) {
  const special = card.rarity === 'rare' || card.rarity === 'mythic';
  return (
    <motion.div
      className="relative"
      style={{ zIndex: revealed && special ? 5 : 1 }}
      initial={{ opacity: 0, y: 160, x: (total / 2 - index) * 40, scale: 0.35, rotate: (index - total / 2) * 5 }}
      animate={{ opacity: 1, y: 0, x: 0, scale: 1, rotate: 0 }}
      transition={{ delay: 0.1 + index * 0.08, type: 'spring', stiffness: 150, damping: 18 }}
    >
      {revealed && special && <RevealBurst rarity={card.rarity} />}
      {/* Tilt + pointer glare on the whole card, face down and face up */}
      <TiltGlare tilt={0.9}>
        <motion.div
          className="preserve-3d relative"
          animate={{ rotateY: revealed ? 180 : 0, scale: revealed ? [1, 1.14, 1] : 1 }}
          transition={{ duration: special ? 0.85 : 0.55, ease: [0.2, 0.8, 0.2, 1] }}
          onClick={onReveal}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onReveal()}
          role={revealed ? undefined : 'button'}
          tabIndex={revealed ? undefined : 0}
          aria-label={revealed ? undefined : t('Turn the card')}
        >
          <div className="backface-hidden cursor-pointer">
            <div className={`relative rounded-[4.6%/3.3%] ${RARITY_META[card.rarity].glow}`}>
              <CardBack size="md" />
            </div>
          </div>
          <div className="backface-hidden absolute inset-0" style={{ transform: 'rotateY(180deg)' }}>
            <CardView card={card} size="md" hover={false} siblings={siblings} />
            {/* First copy of a card the player did not own before */}
            {isNew && revealed && (
              <motion.span
                initial={{ opacity: 0, scale: 0.3, rotate: -18 }}
                animate={{ opacity: 1, scale: 1, rotate: -8 }}
                transition={{ delay: 0.45, type: 'spring', stiffness: 420, damping: 16 }}
                className="btn-gold pointer-events-none absolute -left-3 -top-2 z-10 rounded px-2 py-1 font-display text-xs font-extrabold leading-none"
              >
                {t('New')}
              </motion.span>
            )}
          </div>
        </motion.div>
      </TiltGlare>
      <p className="mt-3 h-5 text-center font-display text-sm font-bold" style={{ color: RARITY_META[card.rarity].color }}>
        {revealed && card.rarity !== 'common' && (
          <motion.span initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="inline-block">
            {RARITY_META[card.rarity].label}
          </motion.span>
        )}
      </p>
    </motion.div>
  );
}

const STRIP: Variants = {
  sealed: { x: 0, y: 0, rotate: 0, opacity: 1 },
  tearing: { x: [0, 30, 190], y: [0, -8, -150], rotate: [0, 5, 48], opacity: [1, 1, 0], transition: { duration: 0.8, delay: 0.35, times: [0, 0.35, 1], ease: 'easeOut' } },
};
const BODY: Variants = {
  sealed: { y: 0, scale: 1, opacity: 1 },
  tearing: { y: [0, 0, 130], scale: [1, 1.06, 0.9], opacity: [1, 1, 0], transition: { duration: 1.4, times: [0, 0.62, 1], ease: 'easeIn' } },
};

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
    playSfx('tear');
    try {
      const [{ cards, newCards }] = await Promise.all([api.openPack(packId!), new Promise((r) => setTimeout(r, TEAR_MS))]);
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

  const reveal = (i: number) => {
    const rarity = cards?.[i]?.card.rarity;
    playSfx('flip');
    if (rarity === 'rare' || rarity === 'mythic') playSfx(rarity);
    setRevealed((r) => new Set(r).add(i));
  };
  /** Turn the remaining cards one after another, the best one last */
  const revealAll = () => cards?.forEach((_, i) => !revealed.has(i) && setTimeout(() => reveal(i), i * 160));
  const allRevealed = cards && revealed.size === cards.length;

  /** The preview only walks through cards that are already face up */
  const turned = cards?.filter((_, i) => revealed.has(i)).map((c) => c.card) ?? [];

  const style = packStyle(packType);
  const glow = { '--glow': style.glow } as CSSProperties;
  return (
    <div className="relative flex min-h-[calc(100dvh-9rem)] flex-col items-center justify-center" style={glow}>
      {stage !== 'open' ? (
        <motion.button onClick={open} initial="sealed" animate={stage === 'tearing' ? 'tearing' : 'sealed'} className="relative grid place-items-center" aria-label={t('Open the pack')}>
          <span className="absolute grid place-items-center opacity-40">
            <Rays color={style.glow} className="h-[46rem] w-[46rem]" />
          </span>
          <motion.span
            className="relative block [filter:drop-shadow(0_40px_40px_rgb(0_0_0/0.75))]"
            animate={stage === 'tearing' ? { rotate: [0, -2, 2.5, -2, 1, 0] } : { y: [0, -12, 0] }}
            transition={stage === 'tearing' ? { duration: 0.4 } : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <motion.span variants={BODY} className="block">
              <PackArt type={packType} className="w-[min(18rem,34vh)]" part="body" />
            </motion.span>
            <motion.span variants={STRIP} className="absolute inset-0 block origin-left">
              <PackArt type={packType} className="w-full" part="strip" />
            </motion.span>
            {/* Light pouring out of the cut */}
            {stage === 'tearing' && (
              <>
                <motion.span
                  className="absolute inset-x-0 h-1 origin-left bg-white shadow-[0_0_24px_8px_var(--glow)]"
                  style={{ top: `${TEAR_AT}%` }}
                  initial={{ scaleX: 0, opacity: 1 }}
                  animate={{ scaleX: 1, opacity: [1, 1, 0] }}
                  transition={{ duration: 0.9, times: [0, 0.6, 1], ease: 'easeOut' }}
                />
                <motion.span
                  className="absolute left-1/2 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,#fff,var(--glow)_22%,transparent_62%)]"
                  style={{ top: `${TEAR_AT}%`, x: '-50%', y: '-50%' }}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: [0, 0.6, 2.6], opacity: [0, 0.9, 0] }}
                  transition={{ duration: 1, delay: 0.5, times: [0, 0.4, 1] }}
                />
              </>
            )}
          </motion.span>
          {stage === 'sealed' && <span className="text-metal relative mt-9 font-display text-2xl font-bold">{t('Tear it open')}</span>}
        </motion.button>
      ) : (
        <>
          <div className={`flex flex-wrap justify-center gap-x-6 gap-y-3 ${cards!.length > 5 ? 'max-w-[66rem]' : ''}`}>
            {cards!.map(({ card, isNew }, i) => (
              <FlipCard key={i} card={card} siblings={turned} isNew={isNew} index={i} total={cards!.length} revealed={revealed.has(i)} onReveal={() => reveal(i)} />
            ))}
          </div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="relative z-10 mt-7 flex flex-wrap justify-center gap-4">
            {!allRevealed && <Button onClick={revealAll}>{t('Turn them all')}</Button>}
            {allRevealed && <Button onClick={() => navigate('/store')}>{t('Back to the store')}</Button>}
            {allRevealed && (
              <Button variant="ghost" onClick={() => navigate('/cards')}>
                {t('See my collection')}
              </Button>
            )}
          </motion.div>
        </>
      )}
    </div>
  );
}
