import { motion, useAnimate } from 'motion/react';
import { useEffect, useState } from 'react';
import type { Square } from '../../shared/api/types';
import { key } from '../../shared/game/board';
import { t } from '../../shared/i18n';
import { uiArt } from '../../shared/ui/art';
import { ImpactBurst, shake, useHit } from '../../shared/ui/fx';
import { DamageFloat, RIM } from './Token';

export const NEXUS_MAX = 25;

/** Painted Nexus crystal in a round metal frame whose rim drains as it loses life. Used on the 2D board and the HUD. */
export function NexusMedal({ hp, mine, className = '' }: { hp: number; mine: boolean; className?: string }) {
  const [missing, setMissing] = useState(false);
  const pct = Math.max(0, Math.min(1, hp / NEXUS_MAX));
  const glow = mine ? '#59c7ff' : '#ff5d55';
  const arc = pct > 0.5 ? glow : pct > 0.25 ? '#ffc14d' : '#ff3b30';
  return (
    <div className={`relative aspect-square rounded-full p-[5%] ${className}`} style={{ background: mine ? RIM.ally : RIM.foe, boxShadow: `0 6px 12px rgb(0 0 0 / 0.8), 0 0 22px -2px ${glow}` }}>
      <div className="relative h-full w-full overflow-hidden rounded-full bg-[#05070f]">
        {!missing && <img src={uiArt(mine ? 'nexus-ally' : 'nexus-foe')} alt="" draggable={false} onError={() => setMissing(true)} className="absolute inset-0 h-full w-full scale-110 object-cover object-[50%_35%]" />}
        <span className="absolute inset-0 rounded-full shadow-[inset_0_2px_4px_rgb(255_255_255/0.35),inset_0_-10px_16px_rgb(0_0_0/0.75)]" />
      </div>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="44.5" fill="none" stroke="#05070f" strokeWidth="6.5" />
        <motion.circle
          cx="50"
          cy="50"
          r="44.5"
          fill="none"
          stroke={arc}
          strokeWidth="4.2"
          strokeLinecap="round"
          initial={false}
          animate={{ pathLength: pct, opacity: pct > 0 ? 1 : 0 }}
          transition={{ type: 'spring', stiffness: 120, damping: 22 }}
          style={{ filter: `drop-shadow(0 0 3px ${arc})` }}
        />
      </svg>
    </div>
  );
}

export function NexusPiece({ hp, mine, view, size, sq, destroyed }: { hp: number; mine: boolean; view: { col: number; row: number }; size: number; sq: Square; destroyed: boolean }) {
  const hit = useHit(hp);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    if (hit.id && scope.current) animate(scope.current, shake(hit.amount, 4), { duration: 0.45 });
  }, [hit, animate, scope]);
  return (
    <div
      data-cell={key(sq)}
      data-target={mine ? 'me' : 'opponent'}
      className={`pointer-events-auto absolute left-0 top-0 ${destroyed ? 'z-30' : ''}`}
      style={{ width: `${100 / size}%`, height: `${100 / size}%`, transform: `translate(${view.col * 100}%, ${view.row * 100}%)` }}
      title={`${t(mine ? 'Your Nexus' : 'Enemy Nexus')}: ${t('{hp} of {max}', { hp, max: NEXUS_MAX })}`}
    >
      <div ref={scope} style={destroyed ? { opacity: 0, transition: 'opacity 0.3s 0.45s' } : undefined} className="absolute inset-0">
        <span className="absolute inset-[-2%] rounded-full opacity-70 [animation:pulse-glow_2.6s_ease-in-out_infinite]" style={{ background: `radial-gradient(circle, ${mine ? 'rgb(89 199 255 / 0.55)' : 'rgb(255 93 85 / 0.55)'}, transparent 68%)` }} />
        <div className="absolute inset-[12%]">
          <NexusMedal hp={hp} mine={mine} />
        </div>
        <span className={`absolute bottom-[3%] left-1/2 z-10 -translate-x-1/2 rounded-md bg-gradient-to-b px-[0.5em] py-[0.1em] font-display text-[clamp(10px,1.6vh,14px)] font-black leading-none text-white shadow-[0_2px_4px_rgb(0_0_0/0.9)] ring-1 ${mine ? 'from-[#2f7fb8] to-[#0e3152] ring-[#9fd8ff]/80' : 'from-[#c2412f] to-[#5e140f] ring-[#f0a58c]/80'}`}>
          {hp}
        </span>
        {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={1.3} />}
        {hit.id > 0 && <DamageFloat key={`dmg-${hit.id}`} amount={hit.amount} />}
      </div>
      {destroyed && <NexusExplosion mine={mine} />}
    </div>
  );
}

const SHARDS = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2;
  const d = 90 + (i % 4) * 45;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: (i % 2 ? 1 : -1) * (200 + i * 30), s: 0.6 + (i % 3) * 0.35 };
});

/** End of the game: the losing Nexus cracks, flashes and blows apart. */
function NexusExplosion({ mine }: { mine: boolean }) {
  const color = mine ? '#7fd4ff' : '#ff8b7a';
  return (
    <div className="pointer-events-none absolute inset-0 z-50">
      <motion.div
        className="absolute inset-[4%] rounded-full bg-white"
        style={{ boxShadow: `0 0 60px 20px ${color}` }}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: [0, 1, 0], scale: [0.8, 1.4, 4.5] }}
        transition={{ duration: 0.9, delay: 0.35, times: [0, 0.2, 1] }}
      />
      {[0, 0.15, 0.3].map((d) => (
        <motion.div
          key={d}
          className="absolute inset-0 rounded-full border-4"
          style={{ borderColor: color }}
          initial={{ scale: 0.6, opacity: 0.9 }}
          animate={{ scale: 7, opacity: 0 }}
          transition={{ duration: 1.1, delay: 0.4 + d, ease: 'easeOut' }}
        />
      ))}
      {SHARDS.map((sh, i) => (
        <motion.span
          key={i}
          className="absolute left-[38%] top-[38%] h-[24%] w-[24%]"
          style={{ clipPath: 'polygon(50% 0, 100% 60%, 30% 100%)', background: `linear-gradient(135deg, #fff, ${color} 45%, ${mine ? '#17486f' : '#5d100f'})` }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 0, scale: sh.s }}
          animate={{ x: sh.x, y: [0, sh.y, sh.y + 60], rotate: sh.r, opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.6, delay: 0.4, ease: [0.15, 0.7, 0.4, 1] }}
        />
      ))}
      <ImpactBurst scale={3} color={color} />
      <motion.span
        className="absolute left-1/2 top-1/2 whitespace-nowrap font-display text-[clamp(13px,3vh,26px)] font-black tracking-[0.2em] text-white"
        style={{ textShadow: `0 0 3px #000, 0 3px 6px #000, 0 0 22px ${color}` }}
        initial={{ x: '-50%', y: '-50%', scale: 3, opacity: 0, rotate: -6 }}
        animate={{ scale: 1, opacity: 1, rotate: -4 }}
        transition={{ delay: 0.7, type: 'spring', stiffness: 260, damping: 14 }}
      >
        {t('NEXUS DESTROYED')}
      </motion.span>
    </div>
  );
}
