import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { Card, CardInstance, Color, LogEntry, ManaPool, Phase, PlayerView } from '../../shared/api/types';
import { CardBack, CardView, type CardSize } from '../../shared/ui/CardView';
import { ManaPip } from '../../shared/ui/ManaCost';

export type Highlight = 'playable' | 'selected' | 'attacking' | 'blocking' | 'target' | null;

export function LifeOrb({ life }: { life: number }) {
  const previous = useRef(life);
  const [deltas, setDeltas] = useState<{ id: number; value: number }[]>([]);
  useEffect(() => {
    const diff = life - previous.current;
    previous.current = life;
    if (!diff) return;
    const id = Date.now() + Math.random();
    setDeltas((d) => [...d, { id, value: diff }]);
    const t = setTimeout(() => setDeltas((d) => d.filter((x) => x.id !== id)), 1400);
    return () => clearTimeout(t);
  }, [life]);
  return (
    <div className="relative">
      <motion.div
        key={life}
        initial={{ scale: 1.35 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 15 }}
        className={`grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br font-display text-2xl font-extrabold ring-2 ${life <= 5 ? 'from-red-500 to-red-900 ring-red-300' : 'from-rose-400 to-rose-800 ring-rose-200/60'}`}
      >
        {life}
      </motion.div>
      <AnimatePresence>
        {deltas.map((d) => (
          <motion.span
            key={d.id}
            initial={{ opacity: 1, y: 0 }}
            animate={{ opacity: 0, y: -40 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.3 }}
            className={`pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 font-display text-2xl font-extrabold ${d.value < 0 ? 'text-red-400' : 'text-emerald-400'}`}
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
  if (!entries.length) return <span className="text-xs text-slate-600">Mana pool empty</span>;
  return (
    <span className="flex items-center gap-2">
      {entries.map((c) => (
        <motion.span key={c} initial={{ scale: 0 }} animate={{ scale: 1 }} className="flex items-center gap-0.5 text-sm font-bold">
          <ManaPip color={c} /> ×{pool[c]}
        </motion.span>
      ))}
    </span>
  );
}

export function PlayerBar({ player, active, awaiting, you }: { player: PlayerView; active: boolean; awaiting: boolean; you?: boolean }) {
  return (
    <div className={`flex items-center gap-4 rounded-xl border px-4 py-2 transition ${awaiting ? 'border-amber-400/60 bg-amber-400/5' : 'border-edge bg-panel/70'}`}>
      <LifeOrb life={player.life} />
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-semibold">
          {player.username} {you && <span className="text-xs text-slate-500">(you)</span>}
          {active && <span className="rounded bg-amber-400/20 px-1.5 text-[10px] font-bold uppercase text-amber-300">Turn</span>}
        </p>
        <p className="truncate text-xs text-slate-500">{player.deckName}</p>
      </div>
      <div className="ml-auto flex items-center gap-4 text-xs text-slate-400">
        <ManaPoolView pool={player.manaPool} />
        <span title="Library">📚 {player.libraryCount}</span>
        <span title="Hand">🂠 {player.handCount}</span>
        <span title="Graveyard">🪦 {player.graveyard.length}</span>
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
  badge?: (c: CardInstance) => string | undefined;
  /** Attacking creatures lunge toward the opponent */
  lunge?: number;
  empty?: string;
}

export function Zone({ cards, lookup, size, highlight, onClick, badge, lunge = 0, empty }: ZoneProps) {
  return (
    <div className="flex min-h-[3rem] flex-wrap items-center justify-center gap-2">
      <AnimatePresence mode="popLayout">
        {cards.map((c) => (
          <motion.div
            key={c.iid}
            layout
            initial={{ opacity: 0, scale: 0.6, y: lunge ? -lunge : 0 }}
            animate={{ opacity: 1, scale: 1, y: c.attacking ? lunge : 0 }}
            exit={{ opacity: 0, scale: 0.4, rotate: 20, filter: 'grayscale(1)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className={c.tapped ? 'mx-4' : ''}
          >
            <CardView
              card={lookup[c.code]}
              size={size}
              tapped={c.tapped}
              damage={c.damage}
              highlight={highlight?.(c) ?? null}
              onClick={onClick?.(c)}
              badge={badge?.(c) ?? (c.summoningSick && lookup[c.code].type === 'creature' ? '💤' : undefined)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
      {!cards.length && empty && <span className="text-xs text-slate-700">{empty}</span>}
    </div>
  );
}

export function OpponentHand({ count }: { count: number }) {
  return (
    <div className="flex justify-center">
      {Array.from({ length: count }, (_, i) => (
        <motion.div key={i} layout initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="-mx-3" style={{ rotate: (i - (count - 1) / 2) * 3 }}>
          <CardBack size="xs" />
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
    <div className="flex items-center gap-1 rounded-full bg-panel/80 p-1 ring-1 ring-edge">
      <span className="px-2 text-xs text-slate-500">T{turn}</span>
      {PHASES.map((p) => (
        <span key={p.id} className="relative px-3 py-1 text-xs font-semibold">
          {phase === p.id && <motion.span layoutId="phase-pill" className="absolute inset-0 rounded-full bg-amber-400" transition={{ type: 'spring', stiffness: 400, damping: 30 }} />}
          <span className={`relative ${phase === p.id ? 'text-slate-950' : 'text-slate-500'}`}>{p.label}</span>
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
