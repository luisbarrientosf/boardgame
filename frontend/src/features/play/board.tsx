import { Axe, Ban, BookOpen, Crown, Droplet, Dices, Flag, Footprints, Gem, Hand, Hourglass, Mountain, Skull, Sparkles, Swords, Timer, WandSparkles, X, Zap, type LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { deckTitle } from '../decks/DeckBox';
import type { Card, CardBackId, CardInstance, Color, GameView, LogEntry, ManaPool, Phase, PlayerView } from '../../shared/api/types';
import { playSfx } from '../../shared/audio/sfx';
import { t } from '../../shared/i18n';
import { logText } from '../../shared/i18n/log';
import { backArt, cardThumb } from '../../shared/ui/art';
import { openPreviewSet, usePreview } from '../../shared/ui/CardPreview';
import { CardBack, CardView } from '../../shared/ui/CardView';
import { ImpactBurst, shake, useCountTo, useHit } from '../../shared/ui/fx';
import { ManaPip } from '../../shared/ui/ManaCost';
import { COLOR_META } from '../../shared/ui/theme';
import { NEXUS_MAX, NexusMedal } from './NexusPiece';

/** The Nexus medal of the HUD: crystal, life ring and a big number that counts down on damage. */
function NexusLife({ life, mine }: { life: number; mine: boolean }) {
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
  const low = shown <= NEXUS_MAX / 4;
  return (
    <div className="relative shrink-0" data-target={mine ? 'me' : 'opponent'} title={t('Nexus HP: reduce the enemy Nexus to 0 to win')}>
      <motion.div key={`shake-${hit.id}`} animate={hit.id ? shake(hit.amount) : undefined} transition={{ duration: 0.45 }} className="relative">
        <NexusMedal hp={life} mine={mine} className="w-[4rem] narrow:w-[3.2rem] short:w-[3.2rem]" />
        <motion.span
          key={shown}
          initial={{ scale: hit.id ? 1.35 : 1 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 14 }}
          className="absolute inset-x-0 bottom-[2%] text-center font-display text-[1.6rem] font-black leading-none tabular-nums"
          style={{ color: low ? '#ffb0a8' : '#fff', textShadow: `0 0 4px #000, 0 2px 0 #000, 0 3px 7px #000, 0 0 16px ${low ? '#ff3b30' : mine ? '#59c7ff' : '#ff5d55'}` }}
        >
          {shown}
        </motion.span>
        {low && shown > 0 && (
          <motion.span className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-[#ff5d55]" animate={{ scale: [1, 1.3], opacity: [0.8, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeOut' }} />
        )}
      </motion.div>
      {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={Math.min(1 + hit.amount * 0.1, 1.6)} />}
      <AnimatePresence>
        {deltas.map((d) => (
          <motion.span
            key={d.id}
            initial={{ opacity: 0, y: -6, scale: 0.4 }}
            animate={{ opacity: [0, 1, 1, 0], y: [-6, -22, -36, -52], scale: [0.4, 1.5, 1.2, 1] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.5, times: [0, 0.15, 0.6, 1] }}
            className={`pointer-events-none absolute left-1/2 top-0 z-40 -ml-6 w-12 text-center font-display text-3xl font-black [text-shadow:0_2px_4px_#000] ${d.value < 0 ? 'text-foe' : 'text-[#7fe0a0]'}`}
          >
            {d.value > 0 ? `+${d.value}` : d.value}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

function ManaPoolView({ pool }: { pool: ManaPool }) {
  const entries = (Object.keys(pool) as Color[]).filter((c) => pool[c] > 0);
  if (!entries.length) return null;
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="panel-inset mt-2 flex flex-wrap items-center gap-x-2.5 rounded-md px-2 py-1" title={t('Mana ready to spend')}>
      {entries.map((c) => (
        <motion.span key={c} initial={{ scale: 0 }} animate={{ scale: 1 }} className="flex items-center gap-1 font-bold tabular-nums">
          <ManaPip color={c} s="sm" /> {pool[c]}
        </motion.span>
      ))}
    </motion.div>
  );
}

const Count = ({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) => (
  <span className="flex items-center gap-1 tabular-nums" title={`${label}: ${value}`}>
    <Icon className="h-3.5 w-3.5 text-gold-deep" strokeWidth={2.2} aria-hidden />
    {value}
  </span>
);

/** Player plate: Nexus medal, name, deck and pile counts. The rim lights up during that player's turn. */
export function PlayerBox({ player, back, active, awaiting, you }: { player: PlayerView; back: CardBackId; active: boolean; awaiting: boolean; you?: boolean }) {
  return (
    <div
      className={`@container relative w-full min-w-0 shrink-0 rounded-xl narrow:p-1.5 short:p-1.5 bg-[linear-gradient(180deg,rgb(24_30_52/0.94),rgb(10_13_25/0.94))] p-2.5 transition-shadow duration-300 ${
        active ? (you ? 'shadow-[0_0_0_1px_#05070e,0_0_0_2.5px_#59c7ff,0_0_26px_-4px_#59c7ff]' : 'shadow-[0_0_0_1px_#05070e,0_0_0_2.5px_#ff5d55,0_0_26px_-4px_#ff5d55]') : 'shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.55),0_10px_20px_rgb(0_0_0/0.5)]'
      }`}
      data-awaiting={awaiting || undefined}
    >
      {/* In a very thin column (small phones lying down) the counts go under the medal */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 @max-[8.5rem]:gap-x-1.5">
        <div className="row-span-2 @max-[8.5rem]:row-span-1">
          <NexusLife life={player.life} mine={!!you} />
        </div>
        <div className="min-w-0 self-end @max-[8.5rem]:self-center">
          <p className={`truncate font-display text-[0.95rem] font-bold leading-tight ${you ? 'text-ally' : 'text-[#ff9b90]'}`}>{player.username}</p>
          <p className="truncate text-[0.75rem] leading-tight text-mist" title={deckTitle({ name: player.deckName })}>{deckTitle({ name: player.deckName })}</p>
        </div>
        <div className="mt-1.5 flex justify-between self-start text-[0.8rem] font-bold @max-[8.5rem]:col-span-2">
          <span className="flex items-center gap-1 tabular-nums" title={`${t('Library')}: ${player.libraryCount}`}>
            <img src={backArt(back)} alt="" className="h-[1.15rem] rounded-[2px] shadow-[0_0_0_1px_#05070e,1.5px_1.5px_0_#3a4058]" />
            {player.libraryCount}
          </span>
          <Count icon={Hand} value={player.handCount} label={t('Hand')} />
          <Count icon={Skull} value={player.graveyard.length} label={t('Graveyard')} />
        </div>
      </div>
      <ManaPoolView pool={player.manaPool} />
    </div>
  );
}

/** Library of a player on the table: a small pile that gets thinner, showing the back they chose. */
export function LibraryPile({ count, back }: { count: number; back: CardBackId }) {
  const layers = Math.min(4, Math.ceil(count / 9));
  return (
    <div className="relative h-[3.4rem] w-[2.5rem] shrink-0" data-library title={`${t('Library')}: ${count}`}>
      {Array.from({ length: layers }, (_, i) => (
        <img key={i} src={backArt(back)} alt="" draggable={false} className="absolute left-0 top-0 h-[3.15rem] w-[2.25rem] rounded-[3px] object-cover shadow-[0_0_0_1px_#05070e,0_2px_4px_rgb(0_0_0/0.8)]" style={{ transform: `translate(${(layers - 1 - i) * 1.5}px, ${(layers - 1 - i) * 1.5}px)` }} />
      ))}
      {!count && <span className="absolute inset-0 rounded-[3px] border border-dashed border-white/20" />}
    </div>
  );
}

export function OpponentHand({ count, back }: { count: number; back: CardBackId }) {
  return (
    <div className="flex h-[clamp(1.6rem,4.6vh,2.8rem)] shrink-0 justify-center overflow-visible" title={t('{n} cards in the enemy hand', { n: count })}>
      {Array.from({ length: count }, (_, i) => {
        const off = i - (count - 1) / 2;
        return (
          <motion.div
            key={i}
            layout
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: -Math.abs(off) * 2.5, opacity: 1, rotate: off * -3 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28, delay: i * 0.03 }}
            className="-mx-[0.75rem] -mt-[1.5rem]"
          >
            <CardBack size="land" design={back} />
          </motion.div>
        );
      })}
    </div>
  );
}

/** Zone with everything a player has lost or spent: the last cards on top, click to look through all of them. */
export function GraveyardZone({ cards, lookup, mine }: { cards: CardInstance[]; lookup: Record<string, Card>; mine: boolean }) {
  const [open, setOpen] = useState(false);
  const last = cards.slice(-4);
  useEffect(() => {
    if (!open) return;
    // Captured first: with a card open on top, Esc closes only that card
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !usePreview.getState().card && setOpen(false);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  return (
    <>
      <button
        type="button"
        data-graveyard={mine ? 'mine' : 'foe'}
        disabled={!cards.length}
        onClick={() => setOpen(true)}
        title={cards.length ? t('See every destroyed card') : t('Destroyed cards will rest here')}
        className="group flex h-[3.4rem] w-full min-w-0 items-center gap-2 overflow-hidden rounded-lg bg-[linear-gradient(180deg,rgb(14_13_22/0.92),rgb(6_6_12/0.92))] px-2 text-left shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(120_110_130/0.4)] transition enabled:hover:shadow-[0_0_0_1px_#05070e,0_0_0_2px_#ecc877]"
      >
        <span className="flex shrink-0 flex-col items-center leading-none text-mist">
          <Skull className="h-4 w-4" aria-hidden />
          <span className="mt-1 font-display text-[0.95rem] font-black tabular-nums text-parchment">{cards.length}</span>
        </span>
        {cards.length ? (
          <span className="flex flex-1 items-center pl-1">
            {last.map((c, i) => (
              <motion.img
                key={c.iid}
                src={cardThumb(c.code)}
                alt={lookup[c.code]?.name}
                initial={{ opacity: 0, y: -24, rotate: 12 }}
                animate={{ opacity: 1, y: 0, rotate: (i - (last.length - 1) / 2) * 4 }}
                className="-ml-1.5 h-[2.7rem] w-[1.95rem] shrink-0 rounded-[3px] object-cover shadow-[0_2px_5px_#000,0_0_0_1px_rgb(160_150_170/0.5)] brightness-75 grayscale-[0.7] transition group-hover:brightness-100 group-hover:grayscale-0"
              />
            ))}
          </span>
        ) : (
          <span className="text-[0.78rem] text-mist/60">{t('Graveyard empty')}</span>
        )}
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[55] grid place-items-center bg-[radial-gradient(ellipse_at_center,rgb(16_14_28/0.85),rgb(2_3_8/0.95))] p-6"
            >
              <div onClick={(e) => e.stopPropagation()} className="flex max-h-[84vh] w-full max-w-5xl flex-col">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <h2 className="flex items-center gap-2.5 font-display text-2xl font-extrabold text-gold">
                    <Skull className="h-6 w-6" aria-hidden />
                    {t(mine ? 'Your graveyard' : 'Enemy graveyard')} <span className="text-mist">({cards.length})</span>
                  </h2>
                  <button type="button" className="btn btn-ghost grid h-10 w-10 place-items-center rounded-full !p-0" onClick={() => setOpen(false)} aria-label={t('Close')}>
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </div>
                <div className="flex flex-wrap justify-center gap-4 overflow-y-auto p-2">
                  {[...cards].reverse().map((c, i, list) => (
                    <CardView key={c.iid} card={lookup[c.code]} size="md" onClick={() => openPreviewSet({ cards: list.map((x) => lookup[x.code]), index: i })} />
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

const PHASES: { id: Phase; label: string; help: string }[] = [
  { id: 'main1', label: 'Main 1', help: 'Move, play cards and declare your attacks' },
  { id: 'combat', label: 'Combat', help: 'Both players may respond with spells and abilities, then the attacks resolve' },
  { id: 'main2', label: 'Main 2', help: 'Use the movement you have left and play cards' },
];

/** The three steps of a turn, with the current one lit. */
export function PhaseTrack({ phase, mine }: { phase: Phase; mine: boolean }) {
  return (
    <ol className="flex shrink-0 items-center gap-1" data-phase={phase}>
      {PHASES.map((p, i) => {
        const on = p.id === phase;
        return (
          <li key={p.id} className="flex items-center gap-1" title={t(p.help)}>
            {i > 0 && <span className="h-px w-2 bg-gold-deep/60 narrow:hidden" />}
            <span
              className={`rounded-md px-2 py-1 text-[0.78rem] font-extrabold leading-none transition narrow:px-1.5 narrow:text-[0.68rem] ${
                on ? (mine ? 'bg-[#59c7ff] text-[#04263a] shadow-[0_0_14px_rgb(89_199_255/0.6)]' : 'bg-[#ff7a6c] text-[#3a0805] shadow-[0_0_14px_rgb(255_93_85/0.6)]') : 'text-mist/70 narrow:hidden'
              }`}
            >
              {t(p.label)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Milliseconds left on the clock the game is waiting on, ticking locally (corrected for the server's clock). */
export function useTimeLeft(game: GameView | null): number | null {
  const skew = useMemo(() => (game ? game.clock.serverNow - Date.now() : 0), [game?.clock.serverNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const deadline = game?.timer?.deadline;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline ? Math.max(0, deadline - (now + skew)) : null;
}

/** Turn or response clock: what is left in seconds over a bar that drains, red and ticking at the end. */
export function CountDown({ game, mine }: { game: GameView; mine: boolean }) {
  const left = useTimeLeft(game);
  const seconds = left === null ? null : Math.ceil(left / 1000);
  const urgent = seconds !== null && seconds <= 10;
  useEffect(() => {
    if (urgent && mine && seconds! > 0) playSfx('tick');
  }, [seconds, urgent, mine]);
  if (seconds === null) return null;
  const share = Math.min(1, left! / game.timer!.limitMs);
  return (
    <div className="w-full" data-timer={game.timer!.kind} title={t(game.timer!.kind === 'turn' ? 'Time left in this turn' : 'Time left to respond')}>
      <div className={`flex items-center justify-between text-[0.82rem] font-bold ${urgent ? 'text-[#ff8b7a]' : mine ? 'text-ally' : 'text-[#ffb9b0]'}`}>
        <span className="flex items-center gap-1.5">
          <Timer className="h-4 w-4" aria-hidden />
          {t(mine ? 'Your time' : 'Rival time')}
        </span>
        <span className={`font-display text-lg font-black tabular-nums leading-none ${urgent ? 'animate-pulse' : ''}`}>{mmss(seconds * 1000)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/80 ring-1 ring-black">
        <div className={`h-full origin-left rounded-full transition-transform duration-300 ease-linear ${urgent ? 'bg-[#ff4a3d]' : mine ? 'bg-[#59c7ff]' : 'bg-[#ff8b7a]'}`} style={{ transform: `scaleX(${share})` }} />
      </div>
    </div>
  );
}

export function TurnTracker({ turn, mine, name }: { turn: number; mine: boolean; name: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 md:shrink-0">
      <span className="grid h-9 w-9 shrink-0 rotate-45 place-items-center rounded-[5px] bg-[linear-gradient(135deg,#f3d99a,#9c7433_55%,#ecc877)] shadow-[0_0_0_1px_#05070e,0_3px_8px_rgb(0_0_0/0.8)]" title={t('Turn {n}', { n: turn })}>
        <span className="grid h-[1.85rem] w-[1.85rem] place-items-center rounded-[3px] bg-[#0b0f1d]">
          <span className="-rotate-45 font-display text-[0.95rem] font-black tabular-nums text-gold">{turn}</span>
        </span>
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={turn}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 10 }}
          transition={{ duration: 0.2 }}
          className={`truncate font-display text-lg font-extrabold leading-none narrow:text-sm ${mine ? 'text-ally' : 'text-[#ff9b90]'}`}
        >
          {mine ? t('Your turn') : t("{player}'s turn", { player: name })}
        </motion.span>
      </AnimatePresence>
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
    <div className="flex shrink-0 items-center gap-1.5 text-[0.85rem] tabular-nums" data-match-clock title={t('Match time')}>
      <Hourglass className="h-3.5 w-3.5 text-gold-deep" aria-hidden />
      <span className="font-bold">{mmss(at - clock.startedAt)}</span>
    </div>
  );
}

/** Ribbon across the middle of the screen for a couple of seconds whenever a turn starts. */
export function TurnBanner({ turn, mine, playing, foe }: { turn: number; mine: boolean; playing: boolean; foe: string }) {
  const [shown, setShown] = useState<{ turn: number; mine: boolean } | null>(null);
  useEffect(() => {
    if (!playing) return setShown(null);
    setShown({ turn, mine });
    const timer = setTimeout(() => setShown((s) => (s?.turn === turn ? null : s)), mine ? 1700 : 1000);
    return () => clearTimeout(timer);
  }, [turn, mine, playing]);
  const glow = shown?.mine ? '#59c7ff' : '#ff5d55';
  return (
    <AnimatePresence>
      {shown && (
        <motion.div key={shown.turn} data-turn-banner className="pointer-events-none fixed inset-0 z-40 grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
          <div className="relative grid w-full place-items-center py-7">
            <motion.div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(90deg, transparent, rgb(6 9 20 / 0.92) 28%, rgb(6 9 20 / 0.92) 72%, transparent)' }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              exit={{ scaleY: 0 }}
              transition={{ duration: 0.22 }}
            />
            {['top-0', 'bottom-0'].map((p) => (
              <motion.span
                key={p}
                className={`absolute ${p} h-[2px] w-[72%]`}
                style={{ background: `linear-gradient(90deg, transparent, #ecc877, #fff6d8, #ecc877, transparent)`, boxShadow: `0 0 16px ${glow}` }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
              />
            ))}
            <motion.span
              className={`relative font-display font-black leading-none tracking-[0.08em] ${shown.mine ? 'text-metal text-[clamp(2.6rem,6vw,4.6rem)]' : 'text-[clamp(1.6rem,3.6vw,2.7rem)] text-[#ffb9b0]'}`}
              initial={{ scale: 1.5, opacity: 0, x: shown.mine ? -40 : 40 }}
              animate={{ scale: 1, opacity: 1, x: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            >
              {shown.mine ? t('Your turn') : t("{player}'s turn", { player: foe })}
            </motion.span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const LOG_ICON: Record<string, LucideIcon> = {
  turn: Hourglass,
  land: Mountain,
  mana: Droplet,
  cast: Sparkles,
  move: Footprints,
  ability: Dices,
  attack: Swords,
  damage: Zap,
  death: Skull,
  draw: BookOpen,
  end: Crown,
  spell: WandSparkles,
  phase: Flag,
  equip: Axe,
  artifact: Gem,
  deny: Ban,
};

function LogIcon({ type }: { type: string }) {
  const Icon = LOG_ICON[type] ?? Sparkles;
  return <Icon className="mt-[0.15em] h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden />;
}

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
  // Only the reader stops the following (wheel, touch or scrollbar): the capped list also moves by itself
  const reading = useRef(false);
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) {
      atBottom.current = true;
      reading.current = false;
      setUnread(0);
    } else if (reading.current) atBottom.current = false;
  };
  const read = () => (reading.current = true);
  return (
    <div className="relative h-full">
      <ul ref={ref} onScroll={onScroll} onWheel={read} onPointerDown={read} className="h-full space-y-1 overflow-y-auto px-3 pb-3 text-[0.8rem] leading-snug">
        {log.map((l) => (
          <motion.li key={l.seq} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className={
              l.type === 'turn'
                ? `flex items-center gap-2 pb-0.5 pt-2 font-display text-[0.72rem] font-bold ${l.playerId === youId ? 'text-ally' : 'text-[#ff9b90]'}`
                : `flex gap-2 rounded-md border-l-2 bg-white/[0.035] px-2 py-1 ${l.playerId === youId ? 'border-ally/70' : l.playerId ? 'border-foe/70' : 'border-gold/70 text-gold'}`
            }
          >
            <LogIcon type={l.type} />
            <span className="min-w-0">{logText(l)}</span>
            {l.type === 'turn' && <span className="h-px flex-1 bg-current opacity-25" />}
          </motion.li>
        ))}
      </ul>
      {unread > 0 && (
        <button
          type="button"
          onClick={() => toBottom()}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-gold px-3 py-1 text-xs font-bold text-[#2a1a05] shadow-lg hover:brightness-110"
        >
          {t('{n} new', { n: unread })}
        </button>
      )}
    </div>
  );
}

/** Lands grouped by color: a painted strip per color with one gem per land (lit = untapped). Clicking it taps one land. */
export function LandsPanel({ lands, lookup, onTap }: { lands: CardInstance[]; lookup: Record<string, Card>; onTap?: (land: CardInstance) => void }) {
  const groups = new Map<Color, CardInstance[]>();
  for (const l of lands) {
    const c = lookup[l.code]?.produces;
    if (c) groups.set(c, [...(groups.get(c) ?? []), l]);
  }
  if (!groups.size) return <p className="rounded-md px-2 py-1.5 text-[0.8rem] text-mist/60 ring-1 ring-white/10">{t('No lands yet')}</p>;
  return (
    <div className="flex flex-col gap-1.5">
      {[...groups.entries()].map(([color, list]) => {
        const untapped = list.filter((l) => !l.tapped);
        const card = lookup[list[0].code];
        const canTap = !!onTap && untapped.length > 0;
        return (
          <motion.button
            key={color}
            layout
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            type="button"
            disabled={!canTap}
            onClick={() => canTap && onTap!(untapped[0])}
            title={`${card.name}: ${t('{n} untapped of {total}', { n: untapped.length, total: list.length })}${canTap ? `. ${t('Click to tap one for mana')}` : ''}`}
            className={`relative flex min-h-[2.3rem] items-center gap-1.5 overflow-hidden rounded-md px-1.5 py-1 text-left ${canTap ? 'shadow-[0_0_0_1px_#05070e,0_0_0_2px_#ecc877] hover:brightness-125' : 'cursor-default shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(120_110_90/0.5)]'} transition`}
            style={{ background: COLOR_META[color].body }}
          >
            <img src={cardThumb(card.code)} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_45%] opacity-70" onError={(e) => (e.currentTarget.style.display = 'none')} />
            <span className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/25 to-black/75" />
            <span className="relative flex min-w-0 flex-1 flex-wrap items-center gap-[3px]">
              {list.map((l, i) => (
                <motion.span key={l.iid} layout initial={{ scale: 0 }} animate={{ scale: 1 }} className={i < untapped.length ? 'drop-shadow-[0_0_5px_rgb(255_240_190/0.7)]' : 'brightness-[0.4] saturate-50'}>
                  <ManaPip color={color} s="sm" />
                </motion.span>
              ))}
            </span>
            <span className="relative font-display text-[0.95rem] font-black tabular-nums text-white [text-shadow:0_1px_3px_#000]">{untapped.length}</span>
          </motion.button>
        );
      })}
    </div>
  );
}
