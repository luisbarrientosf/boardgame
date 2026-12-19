import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, CardInstance, Color, GameView, LogEntry, ManaPool, PlayerView } from '../../shared/api/types';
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

export const NEXUS_MAX = 25;

/** Compact player box shown to the left of each hand. */
export function PlayerBox({ player, active, awaiting, you }: { player: PlayerView; active: boolean; awaiting: boolean; you?: boolean }) {
  const hasMana = (Object.keys(player.manaPool) as Color[]).some((c) => player.manaPool[c] > 0);
  return (
    <div
      className={`flex w-44 shrink-0 flex-col gap-1.5 rounded-lg border p-2 transition-colors ${awaiting ? 'border-amber-400/60 bg-neutral-900 shadow-[0_0_12px_-4px_rgb(251_191_36/0.5)]' : 'border-neutral-800 bg-neutral-900/70'}`}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <span className="truncate">{player.username}</span>
          {active && <span className="shrink-0 rounded bg-amber-400/15 px-1 text-[9px] font-bold uppercase text-amber-300">Turn</span>}
        </p>
        <p className="truncate text-[11px] text-neutral-500">{you ? 'You · ' : ''}{player.deckName}</p>
      </div>
      {/* The Nexus is the only life that matters: it decides the game */}
      <div className="flex items-center gap-2" title="Nexus HP: reduce the enemy Nexus to 0 to win">
        <LifeOrb life={player.life} target={you ? 'me' : 'opponent'} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-300">🔮 Nexus</p>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-black/70">
            <motion.div
              className={`h-full origin-left ${player.life / NEXUS_MAX > 0.5 ? 'bg-violet-400' : player.life / NEXUS_MAX > 0.25 ? 'bg-amber-400' : 'bg-red-500'}`}
              animate={{ scaleX: Math.max(0, player.life / NEXUS_MAX) }}
              transition={{ type: 'spring', stiffness: 140, damping: 20 }}
            />
          </div>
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
  badge?: (c: CardInstance) => string | undefined;
  empty?: string;
}

export function Zone({ cards, lookup, size, highlight, onClick, badge, empty }: ZoneProps) {
  return (
    <div className="flex min-h-0 flex-wrap items-center justify-center gap-2">
      <AnimatePresence mode="popLayout">
        {cards.map((c) => (
          <motion.div
            key={c.iid}
            layout
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: [1, 1, 0], scale: [1, 1.15, 0.3], rotate: [0, -8, 24], y: [0, -6, 18], transition: { duration: 0.5, times: [0, 0.3, 1] } }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className={c.tapped ? 'mx-[2.5%]' : ''}
          >
            <CardView
              card={lookup[c.code]}
              size={size}
              iid={c.iid}
              tapped={c.tapped}
              highlight={highlight?.(c) ?? null}
              onClick={onClick?.(c)}
              badge={badge?.(c)}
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

export function TurnTracker({ turn, mine, name }: { turn: number; mine: boolean; name: string }) {
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-full bg-neutral-900 py-0.5 pl-3 pr-0.5 ring-1 ring-neutral-800">
      <span className="text-xs text-neutral-500">Turn {turn}</span>
      <motion.span
        key={`${turn}`}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={`rounded-full px-3 py-1 text-xs font-bold ${mine ? 'bg-amber-400 text-neutral-950' : 'bg-neutral-800 text-neutral-300'}`}
      >
        {mine ? 'Your turn' : `${name}'s turn`}
      </motion.span>
    </div>
  );
}

const mmss = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/** Match clock: total game time and time spent in the current turn. Uses the server clock (corrected for skew). */
export function MatchClock({ clock }: { clock: NonNullable<GameView['clock']> }) {
  // Difference between the server's clock and ours, measured when the view arrived
  const skew = useMemo(() => clock.serverNow - Date.now(), [clock.serverNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (clock.finishedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [clock.finishedAt]);
  const at = clock.finishedAt ?? now + skew;
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-full bg-neutral-900 px-3 py-1 text-xs tabular-nums ring-1 ring-neutral-800" data-match-clock title="Match time · time in this turn">
      <span className="text-neutral-200">⏱ {mmss(at - clock.startedAt)}</span>
      {!clock.finishedAt && <span className="text-neutral-500">turn {mmss(at - clock.turnStartedAt)}</span>}
    </div>
  );
}

/** "Your turn" banner in the middle of the screen for a couple of seconds whenever your turn starts. */
export function TurnBanner({ turn, mine, playing }: { turn: number; mine: boolean; playing: boolean }) {
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!mine || !playing) return;
    setShown(turn);
    const t = setTimeout(() => setShown((s) => (s === turn ? null : s)), 1900);
    return () => clearTimeout(t);
  }, [turn, mine, playing]);
  return (
    <AnimatePresence>
      {shown !== null && (
        <motion.div
          key={shown}
          data-turn-banner
          className="pointer-events-none fixed inset-0 z-40 grid place-items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35 } }}
        >
          <motion.div
            initial={{ scale: 1.6, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="flex flex-col items-center rounded-2xl bg-black/65 px-12 py-5 ring-1 ring-amber-400/40 backdrop-blur-sm"
          >
            <span className="font-display text-5xl font-extrabold tracking-wide text-amber-300 drop-shadow-[0_3px_10px_rgb(0_0_0)]">Your turn</span>
            <span className="mt-1 text-sm tracking-widest text-neutral-300">TURN {shown}</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const LOG_ICON: Record<string, string> = { turn: '⏳', land: '🌄', mana: '💧', cast: '✨', move: '👣', ability: '🎲', attack: '⚔️', block: '🛡️', damage: '💥', death: '💀', draw: '🂠', phase: '➡️', end: '🏆', spell: '🔮' };

export function GameLog({ log, youId }: { log: LogEntry[]; youId: string }) {
  const ref = useRef<HTMLUListElement>(null);
  /** Follow new entries while the reader is at the bottom; stop following while they scroll up to read */
  const atBottom = useRef(true);
  const [unread, setUnread] = useState(0);
  const lastSeq = log.at(-1)?.seq ?? 0;
  const seenSeq = useRef(lastSeq);
  const toBottom = (smooth = true) => {
    const el = ref.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    atBottom.current = true;
    setUnread(0);
  };
  useEffect(() => {
    // Keyed on the last entry's seq (the log is capped, so its length stops changing once full)
    const fresh = lastSeq - seenSeq.current;
    seenSeq.current = lastSeq;
    if (fresh <= 0) return;
    if (atBottom.current) toBottom();
    else setUnread((n) => n + fresh);
  }, [lastSeq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => toBottom(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const lastTop = useRef(0);
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    // Only a scroll up (the reader) stops following; our own smooth scrolling only goes down
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) {
      atBottom.current = true;
      setUnread(0);
    } else if (el.scrollTop < lastTop.current - 2) atBottom.current = false;
    lastTop.current = el.scrollTop;
  };
  return (
    <div className="relative h-full">
      <ul ref={ref} onScroll={onScroll} className="h-full space-y-1 overflow-y-auto p-3 text-xs">
        {log.map((l) => (
          <motion.li key={l.seq} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className={`rounded px-2 py-1 ${l.playerId === youId ? 'bg-sky-500/10 text-sky-200' : l.playerId ? 'bg-rose-500/10 text-rose-200' : 'bg-white/5 text-amber-200'}`}>
            <span className="mr-1">{LOG_ICON[l.type] ?? '•'}</span>
            {l.message}
          </motion.li>
        ))}
      </ul>
      {unread > 0 && (
        <button
          type="button"
          onClick={() => toBottom()}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-neutral-950 shadow-lg hover:bg-amber-300"
        >
          ↓ {unread} new
        </button>
      )}
    </div>
  );
}

/** Lands grouped by color: one chip per color with untapped/total. Clicking a chip taps one untapped land of that color. */
export function LandsPanel({ lands, lookup, onTap }: { lands: CardInstance[]; lookup: Record<string, Card>; onTap?: (land: CardInstance) => void }) {
  const groups = new Map<Color, CardInstance[]>();
  for (const l of lands) {
    const c = lookup[l.code]?.produces;
    if (c) groups.set(c, [...(groups.get(c) ?? []), l]);
  }
  if (!groups.size) return <p className="text-xs text-neutral-700">No lands</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {[...groups.entries()].map(([color, list]) => {
        const untapped = list.filter((l) => !l.tapped);
        const card = lookup[list[0].code];
        const canTap = !!onTap && untapped.length > 0;
        return (
          <motion.button
            key={color}
            layout
            type="button"
            disabled={!canTap}
            onClick={() => canTap && onTap!(untapped[0])}
            title={`${card.name}: ${untapped.length} untapped of ${list.length}${canTap ? ' — click to tap one for mana' : ''}`}
            className={`flex items-center gap-1 rounded-lg border-2 bg-neutral-900 px-1.5 py-1 text-xs transition ${canTap ? 'cursor-pointer border-amber-100/80 shadow-[0_0_10px_rgb(253_230_138/0.35)] hover:bg-neutral-800' : 'cursor-default border-black'}`}
          >
            <span className="text-base leading-none">{card.art}</span>
            <ManaPip color={color} />
            <span className="font-bold tabular-nums text-neutral-200">{untapped.length}</span>
            <span className="text-neutral-500">/{list.length}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
