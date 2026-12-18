import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Card, CardInstance, Color, LogEntry, ManaPool, Phase, PlayerView } from '../../shared/api/types';
import { CardBack, CardView, type CardSize, type Highlight } from '../../shared/ui/CardView';
import { ImpactBurst, shake, useCountTo, useHit } from '../../shared/ui/fx';
import { ManaPip } from '../../shared/ui/ManaCost';

export function LifeOrb({ life, target }: { life: number; target: string }) {
  const shown = useCountTo(life);
  const hit = useHit(life);
  const previous = useRef(life);
  const [deltas, setDeltas] = useState<{ id: number; value: number }[]>([]);
  useEffect(() => {
    const diff = life - previous.current;
    previous.current = life;
    if (!diff) return;
    const id = Date.now() + Math.random();
    setDeltas((d) => [...d, { id, value: diff }]);
    const t = setTimeout(() => setDeltas((d) => d.filter((x) => x.id !== id)), 1600);
    return () => clearTimeout(t);
  }, [life]);
  const counting = shown !== life;
  const low = shown <= 5;
  return (
    <div className="relative" data-target={target}>
      <motion.div key={`shake-${hit.id}`} animate={hit.id ? shake(hit.amount) : undefined} transition={{ duration: 0.45 }} className="relative">
        <motion.div
          key={shown}
          initial={{ scale: counting || hit.id ? 1.22 : 1 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 14 }}
          className={`relative grid h-10 w-10 place-items-center overflow-hidden rounded-full border-2 bg-neutral-900 font-display text-lg font-extrabold tabular-nums ${low ? 'border-red-500 text-red-400' : 'border-neutral-600 text-neutral-100'} ${counting ? 'text-red-300' : ''}`}
        >
          {hit.id > 0 && (
            <motion.span
              key={hit.id}
              className="absolute inset-0 bg-red-500"
              initial={{ opacity: 0.75 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
            />
          )}
          <span className="relative">{shown}</span>
        </motion.div>
        {low && shown > 0 && (
          <motion.span
            className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-red-500/70"
            animate={{ scale: [1, 1.35], opacity: [0.7, 0] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }}
          />
        )}
      </motion.div>
      {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={Math.min(1 + hit.amount * 0.12, 1.8)} />}
      <AnimatePresence>
        {deltas.map((d) => (
          <motion.span
            key={d.id}
            initial={{ opacity: 0, y: -6, scale: 0.4 }}
            animate={{ opacity: [0, 1, 1, 0], y: [-6, -22, -36, -52], scale: [0.4, 1.5, 1.2, 1] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.5, times: [0, 0.15, 0.6, 1] }}
            className={`pointer-events-none absolute left-1/2 top-0 z-40 -ml-4 w-8 text-center font-display text-2xl font-extrabold drop-shadow-[0_2px_4px_rgb(0_0_0/0.9)] ${d.value < 0 ? 'text-red-400' : 'text-emerald-400'}`}
          >
            {d.value > 0 ? `+${d.value}` : d.value}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ManaPoolView({ pool }: { pool: ManaPool }) {
  const entries = (Object.keys(pool) as Color[]).filter((c) => pool[c] > 0);
  if (!entries.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 rounded-full bg-black/40 px-2 py-0.5">
      {entries.map((c) => (
        <motion.span key={c} initial={{ scale: 0 }} animate={{ scale: 1 }} className="flex items-center gap-0.5 text-sm font-bold">
          <ManaPip color={c} /> ×{pool[c]}
        </motion.span>
      ))}
    </span>
  );
}

/** Compact player box shown to the left of each hand. */
export function PlayerBox({ player, active, awaiting, you }: { player: PlayerView; active: boolean; awaiting: boolean; you?: boolean }) {
  const hasMana = (Object.keys(player.manaPool) as Color[]).some((c) => player.manaPool[c] > 0);
  return (
    <div
      className={`flex w-44 shrink-0 flex-col gap-1.5 rounded-lg border p-2 transition-colors ${awaiting ? 'border-amber-400/60 bg-neutral-900 shadow-[0_0_12px_-4px_rgb(251_191_36/0.5)]' : 'border-neutral-800 bg-neutral-900/70'}`}
    >
      <div className="flex items-center gap-2">
        <LifeOrb life={player.life} target={you ? 'me' : 'opponent'} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <span className="truncate">{player.username}</span>
            {active && <span className="shrink-0 rounded bg-amber-400/15 px-1 text-[9px] font-bold uppercase text-amber-300">Turn</span>}
          </p>
          <p className="truncate text-[11px] text-neutral-500">{you ? 'You · ' : ''}{player.deckName}</p>
        </div>
      </div>
      <div className="flex justify-between text-xs text-neutral-400">
        <span title="Library">📚 {player.libraryCount}</span>
        <span title="Hand">🂠 {player.handCount}</span>
        <span title="Graveyard">🪦 {player.graveyard.length}</span>
      </div>
      <div className="flex h-6 items-center">
        {hasMana ? <ManaPoolView pool={player.manaPool} /> : <span className="text-[11px] text-neutral-700">No mana floating</span>}
      </div>
    </div>
  );
}

interface ZoneProps {
  cards: CardInstance[];
  lookup: Record<string, Card>;
  size: CardSize;
  highlight?: (c: CardInstance) => Highlight;
  onClick?: (c: CardInstance) => (() => void) | undefined;
  /** Press-and-drag targeting (combat arrows) */
  onPointerDown?: (c: CardInstance) => ((e: ReactPointerEvent) => void) | undefined;
  badge?: (c: CardInstance) => string | undefined;
  /** Attacking creatures lunge toward the opponent (px) */
  lunge?: number;
  empty?: string;
}

export function Zone({ cards, lookup, size, highlight, onClick, onPointerDown, badge, lunge = 0, empty }: ZoneProps) {
  return (
    <div className="flex min-h-0 flex-wrap items-center justify-center gap-2">
      <AnimatePresence mode="popLayout">
        {cards.map((c) => (
          <motion.div
            key={c.iid}
            layout
            initial={{ opacity: 0, scale: 0.6, y: lunge ? -lunge : 0 }}
            animate={{ opacity: 1, scale: 1, y: c.attacking ? lunge : 0 }}
            exit={{ opacity: [1, 1, 0], scale: [1, 1.15, 0.3], rotate: [0, -8, 24], y: [0, -6, 18], transition: { duration: 0.5, times: [0, 0.3, 1] } }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className={`${c.tapped ? 'mx-[2.5%]' : ''} ${onPointerDown?.(c) ? 'touch-none' : ''}`}
            onPointerDown={onPointerDown?.(c)}
          >
            <CardView
              card={lookup[c.code]}
              size={size}
              iid={c.iid}
              tapped={c.tapped}
              damage={c.damage}
              highlight={highlight?.(c) ?? null}
              onClick={onClick?.(c)}
              badge={badge?.(c) ?? (c.summoningSick && lookup[c.code].type === 'creature' ? '💤' : undefined)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
      {!cards.length && empty && <span className="text-xs text-neutral-700">{empty}</span>}
    </div>
  );
}

export function OpponentHand({ count }: { count: number }) {
  return (
    <div className="flex h-[clamp(1.8rem,5vh,3rem)] shrink-0 justify-center overflow-visible">
      {Array.from({ length: count }, (_, i) => (
        <motion.div key={i} layout initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="-mx-[0.6rem] -mt-[1.2rem]" style={{ rotate: (i - (count - 1) / 2) * -3 }}>
          <CardBack size="land" />
        </motion.div>
      ))}
    </div>
  );
}

const PHASES: { id: Phase; label: string }[] = [
  { id: 'main1', label: 'Main 1' },
  { id: 'attack', label: 'Attack' },
  { id: 'block', label: 'Block' },
  { id: 'main2', label: 'Main 2' },
];

export function PhaseTracker({ phase, turn }: { phase: Phase; turn: number }) {
  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-neutral-900 p-0.5 ring-1 ring-neutral-800">
      <span className="px-2 text-xs text-neutral-500">T{turn}</span>
      {PHASES.map((p) => (
        <span key={p.id} className="relative px-2.5 py-1 text-xs font-semibold">
          {phase === p.id && <motion.span layoutId="phase-pill" className="absolute inset-0 rounded-full bg-amber-400" transition={{ type: 'spring', stiffness: 400, damping: 30 }} />}
          <span className={`relative ${phase === p.id ? 'text-neutral-950' : 'text-neutral-500'}`}>{p.label}</span>
        </span>
      ))}
    </div>
  );
}

const LOG_ICON: Record<string, string> = { turn: '⏳', land: '🌄', mana: '💧', cast: '✨', attack: '⚔️', block: '🛡️', damage: '💥', death: '💀', draw: '🂠', phase: '➡️', end: '🏆' };

export function GameLog({ log, youId }: { log: LogEntry[]; youId: string }) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
  }, [log.length]);
  return (
    <ul ref={ref} className="h-full space-y-1 overflow-y-auto p-3 text-xs">
      {log.map((l) => (
        <motion.li key={l.seq} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className={`rounded px-2 py-1 ${l.playerId === youId ? 'bg-sky-500/10 text-sky-200' : l.playerId ? 'bg-rose-500/10 text-rose-200' : 'bg-white/5 text-amber-200'}`}>
          <span className="mr-1">{LOG_ICON[l.type] ?? '•'}</span>
          {l.message}
        </motion.li>
      ))}
    </ul>
  );
}
