import { Shield } from 'lucide-react';
import { motion, useAnimate, useIsPresent } from 'motion/react';
import { createContext, useContext, useEffect, useState, type RefObject } from 'react';
import type { Card, CardInstance, DiceRoll } from '../../shared/api/types';
import { tokenArt } from '../../shared/ui/art';
import { ImpactBurst, shake, useHit } from '../../shared/ui/fx';
import { t } from '../../shared/i18n';
import { Gem } from '../../shared/ui/icons';
import { COLOR_META, realmOf } from '../../shared/ui/theme';
import { useCatalog } from '../../shared/store/catalog';
import { AttackPlate, GearDiscs, HpPlate, MovesPlate, ReachPlate, StatusDiscs } from './badges';

/** Latest dice roll, readable by tokens that are already unmounting (their props are frozen). */
export const RollContext = createContext<RefObject<DiceRoll | null> | null>(null);

/** Team rims: blue steel for you, red iron for the enemy, white gold while a unit can still act. */
export const RIM = {
  ally: 'linear-gradient(155deg, #d8f2ff, #4aa9e0 30%, #17486f 62%, #8fd6ff)',
  foe: 'linear-gradient(155deg, #ffd6c7, #d9402f 30%, #5d100f 62%, #ff9b84)',
  ready: 'linear-gradient(155deg, #fffdf0, #ffe08a 32%, #c98a1f 62%, #fff3c4)',
};

export function HpBar({ hp, max, className = 'h-[9%] min-h-[5px]' }: { hp: number; max: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, hp / max));
  const color = pct > 0.6 ? 'from-[#8ff0ad] to-[#2b9e58]' : pct > 0.3 ? 'from-[#ffe08a] to-[#d08a1c]' : 'from-[#ff9a8a] to-[#c4202a]';
  return (
    <div className={`w-full overflow-hidden rounded-full bg-black/90 p-px ring-1 ring-black ${className}`}>
      <motion.div className={`h-full origin-left rounded-full bg-gradient-to-b ${color}`} initial={false} animate={{ scaleX: pct }} transition={{ type: 'spring', stiffness: 160, damping: 22 }} />
    </div>
  );
}

/** The card's painting, or its glyph while the illustration is missing. */
export function TokenArt({ card, className = '' }: { card: Card; className?: string }) {
  const [missing, setMissing] = useState(false);
  const realm = COLOR_META[realmOf(card)];
  return (
    <span className={`absolute inset-0 grid place-items-center overflow-hidden ${className}`} style={{ background: `radial-gradient(circle at 50% 35%, ${realm.glow}55, #05070f 80%)` }}>
      {missing ? (
        <span className="text-[clamp(0.9rem,3.6vh,2.2rem)] leading-none">{card.art}</span>
      ) : (
        <img src={tokenArt(card.code)} alt="" draggable={false} onError={() => setMissing(true)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </span>
  );
}

interface TokenProps {
  unit: CardInstance;
  card: Card;
  mine: boolean;
  ready: boolean;
  /** Movement left to show */
  moves?: number;
  /** Your unit has nothing left to do this turn */
  spent?: boolean;
  lifted?: boolean;
  /** Its attack is being played: swing towards the target */
  lunge?: { seq: number; dx: number; dy: number };
  /** It has announced an attack */
  declared?: boolean;
}

const PLATE = 'absolute z-10 text-[clamp(8px,var(--plate,1.65vh),18px)]';
/** Pulls back, hits at 55% (when the damage shows) and returns */
const LUNGE_MS = 600;

/** A creature or artifact on the board: its painting in a metal frame, numbers on top and the HP bar at the bottom. */
export function Token({ unit, card, mine, ready, moves = 0, spent, lifted, lunge, declared }: TokenProps) {
  const cards = useCatalog((s) => s.cards);
  const present = useIsPresent();
  const hit = useHit(unit.hp);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    if (hit.id && scope.current) animate(scope.current, shake(hit.amount, 3), { duration: 0.4 });
  }, [hit, animate, scope]);
  useEffect(() => {
    if (lunge && scope.current) animate(scope.current, { x: ['0%', `${lunge.dx * -14}%`, `${lunge.dx * 46}%`, '0%'], y: ['0%', `${lunge.dy * -14}%`, `${lunge.dy * 46}%`, '0%'] }, { duration: LUNGE_MS / 1000, times: [0, 0.3, 0.55, 1], ease: 'easeInOut' });
  }, [lunge?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!present) return <DestroyedToken card={card} unit={unit} />;
  const big = Math.min(hit.amount, 12);
  const artifact = card.type === 'artifact';
  /** Artifacts are drawn as cut stones instead of coins */
  const shape = artifact ? 'rounded-[6%] [clip-path:polygon(16%_0,84%_0,100%_16%,100%_84%,84%_100%,16%_100%,0_84%,0_16%)]' : 'rounded-[20%]';
  const precious = card.rarity === 'rare' || card.rarity === 'mythic';

  return (
    <div className="relative h-full w-full">
      {ready && <span className="token-ready pointer-events-none absolute inset-0 rounded-[20%]" />}
      <div ref={scope} className="relative h-full w-full">
        <div
          className={`relative h-full w-full ${shape} p-[4.5%] transition-[filter] duration-300 ${lifted ? 'shadow-[0_16px_26px_rgb(0_0_0/0.85)]' : 'shadow-[0_5px_9px_rgb(0_0_0/0.8),0_0_0_1px_rgb(0_0_0/0.9)]'} ${
            spent ? 'brightness-[0.55] saturate-[0.35]' : ''
          }`}
          style={{ background: ready ? RIM.ready : mine ? RIM.ally : RIM.foe }}
        >
          <div className={`relative h-full w-full overflow-hidden ${artifact ? shape : 'rounded-[17%]'} shadow-[0_0_0_1px_#05070f]`}>
            <TokenArt card={card} />
            <span className={`absolute inset-0 bg-gradient-to-t ${mine ? 'from-[#0b3557]/90' : 'from-[#5a0f10]/90'} via-transparent via-45% to-black/25`} />
            <span className="absolute inset-0 rounded-[inherit] shadow-[inset_0_1px_2px_rgb(255_255_255/0.45),inset_0_-3px_8px_rgb(0_0_0/0.6)]" />
            {precious && !spent && <span className="sheen" />}
            <div className="absolute inset-x-[9%] bottom-[7%]">
              <HpBar hp={unit.hp} max={unit.live?.maxHp ?? card.unit!.hp} className="h-[clamp(5px,0.85vh,8px)]" />
            </div>
            {hit.id > 0 && (
              <motion.span key={`flash-${hit.id}`} className="pointer-events-none absolute inset-0 bg-[#ff4a3d] mix-blend-screen" initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.5 }} />
            )}
          </div>
        </div>
        {/* Numbers on top (attack left, HP right); reach, movement and sleep below */}
        {artifact ? (
          <span className={`${PLATE} -left-[3%] -top-[4%] grid h-[1.5em] w-[1.5em] place-items-center rounded-[0.35em] bg-[#0b0f1f]/95 text-gold ring-1 ring-[#ecc877]/80`} title={t('Artifact')}>
            <Gem className="h-[1em] w-[1em]" aria-hidden />
          </span>
        ) : (
          <AttackPlate unit={unit} card={card} className={`${PLATE} -left-[3%] -top-[4%]`} />
        )}
        <HpPlate unit={unit} card={card} className={`${PLATE} -right-[3%] -top-[4%]`} />
        <ReachPlate unit={unit} card={card} className={`${PLATE} -bottom-[4%] -left-[3%]`} />
        <GearDiscs unit={unit} card={card} cards={cards} className={`${PLATE} -left-[6%] top-[34%]`} />
        <StatusDiscs unit={unit} declared={declared} className={`${PLATE} -right-[6%] top-[34%] flex-col`} />
        {moves > 0 && <MovesPlate squares={moves} className={`${PLATE} -bottom-[4%] -right-[3%]`} />}
      </div>
      {/* Shield: a bubble around the token */}
      {unit.shielded && (
        <motion.span
          className="pointer-events-none absolute -inset-[9%] z-10 rounded-[26%] border-2 border-[#a8f0ff]/80 bg-[radial-gradient(circle_at_35%_25%,rgb(220_252_255/0.55),rgb(80_210_255/0.12)_55%,rgb(80_210_255/0.4))] shadow-[0_0_18px_3px_rgb(103_225_255/0.6)]"
          initial={{ scale: 1.5, opacity: 0 }}
          animate={{ scale: [1, 1.04, 1], opacity: 1 }}
          transition={{ scale: { duration: 2, repeat: Infinity }, opacity: { duration: 0.3 } }}
          title={t('Shielded: immune until its next turn')}
        >
          <Shield className="absolute bottom-[8%] left-1/2 h-[24%] w-[24%] -translate-x-1/2 text-[#e8fcff] drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]" fill="#1a7fa3" strokeWidth={2.4} aria-hidden />
        </motion.span>
      )}
      {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={0.6 + big * 0.12} />}
      {hit.id > 0 && <DamageFloat key={`dmg-${hit.id}`} amount={hit.amount} />}
    </div>
  );
}

/** Damage number over a piece: bigger and hotter the harder the hit. */
export function DamageFloat({ amount, lethal }: { amount: number; lethal?: boolean }) {
  const big = Math.min(amount, 12);
  const color = lethal || big >= 7 ? '#ffd166' : big >= 4 ? '#ff9b4a' : '#ff6b5e';
  return (
    <motion.span
      className="pointer-events-none absolute left-1/2 top-0 z-40 -ml-8 w-16 text-center font-display text-[clamp(1.2rem,3.6vh,2rem)] font-black"
      style={{ color, textShadow: `0 0 2px #000, 0 2px 0 #1a0505, 0 3px 6px #000, 0 0 16px ${color}` }}
      initial={{ opacity: 0, scale: 0.4, y: 0 }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.5 + big * 0.12, 1.05 + big * 0.06, 1], y: [0, -14 - big, -26 - big * 1.5, -44 - big * 2] }}
      transition={{ duration: 1.15 + big * 0.04, times: [0, 0.15, 0.6, 1] }}
    >
      -{amount}
    </motion.span>
  );
}

const SHARDS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.4;
  const d = 55 + (i % 4) * 18;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d - 10, r: (i % 2 ? 1 : -1) * (120 + i * 25), col: i % 4, row: Math.floor(i / 4) };
});

/** Played while the token unmounts: lethal damage number, the painting shatters into shards, and a stamp. */
function DestroyedToken({ card, unit }: { card: Card; unit: CardInstance }) {
  const roll = useContext(RollContext)?.current;
  const lethal = (roll?.kind === 'attack' || roll?.kind === 'spell') && roll.target && unit.pos && roll.target.x === unit.pos.x && roll.target.y === unit.pos.y ? roll.total : null;
  return (
    <div className="relative h-full w-full">
      <motion.div
        className="absolute inset-0 overflow-hidden rounded-[20%] ring-2 ring-[#ff5d55]"
        initial={{ scale: 1, opacity: 1 }}
        animate={{ scale: [1, 1.16, 1.1], opacity: [1, 1, 0], rotate: [0, -5, 4] }}
        transition={{ duration: 0.34, times: [0, 0.6, 1] }}
      >
        <TokenArt card={card} />
        <motion.span className="absolute inset-0 bg-[#ff3b2e] mix-blend-screen" initial={{ opacity: 0 }} animate={{ opacity: [0, 1] }} transition={{ duration: 0.3 }} />
      </motion.div>
      {/* Each shard keeps its piece of the painting */}
      {SHARDS.map((sh, i) => (
        <motion.span
          key={i}
          className="absolute h-[34%] w-[26%]"
          style={{
            left: `${sh.col * 25}%`,
            top: `${sh.row * 33}%`,
            clipPath: i % 2 ? 'polygon(0 0, 100% 18%, 62% 100%, 12% 70%)' : 'polygon(18% 0, 100% 40%, 80% 100%, 0 78%)',
            backgroundImage: `linear-gradient(rgb(150 20 14 / 0.35), rgb(150 20 14 / 0.35)), url(${tokenArt(card.code)})`,
            backgroundColor: '#7a1c18',
            backgroundSize: '400% 300%',
            backgroundPosition: `${sh.col * 33.3}% ${sh.row * 50}%`,
          }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 0 }}
          animate={{ x: sh.x, y: [0, sh.y, sh.y + 55], rotate: sh.r, opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.05, delay: 0.24, ease: [0.2, 0.7, 0.4, 1], opacity: { duration: 1.05, delay: 0.24, times: [0, 0.05, 0.6, 1] } }}
        />
      ))}
      <ImpactBurst scale={1.7} color="rgb(255 122 74)" />
      {lethal !== null && <DamageFloat amount={lethal} lethal />}
      <motion.span
        className="pointer-events-none absolute left-1/2 top-1/2 z-50 whitespace-nowrap font-display text-[clamp(9px,1.7vh,15px)] font-black tracking-[0.18em] text-[#ffb4a6] [text-shadow:0_0_3px_#000,0_2px_4px_#000,0_0_14px_#ff3b2e]"
        initial={{ x: '-50%', y: '-50%', scale: 2.6, opacity: 0, rotate: -10 }}
        animate={{ scale: 1, opacity: [0, 1, 1, 0], rotate: -6 }}
        transition={{ duration: 1.2, delay: 0.15, times: [0, 0.2, 0.85, 1] }}
      >
        {t('DESTROYED')}
      </motion.span>
    </div>
  );
}
