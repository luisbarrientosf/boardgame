import { AnimatePresence, animate, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { Card, CardInstance, GameAction } from '../../shared/api/types';
import { canAfford } from '../../shared/game/mana';
import { useAuth } from '../../shared/store/auth';
import { useCatalog } from '../../shared/store/catalog';
import { useSettings } from '../../shared/store/settings';
import { useWallet } from '../../shared/store/wallet';
import { openPreview, type PreviewAction } from '../../shared/ui/CardPreview';
import { CardView, type Highlight } from '../../shared/ui/CardView';
import { Button, Spinner } from '../../shared/ui/primitives';
import { shake, useHit } from '../../shared/ui/fx';
import { toast } from '../../shared/ui/toast';
import { ArrowsLayer, type ArrowSpec } from './ArrowsLayer';
import { GameLog, OpponentHand, PhaseTracker, PlayerBox, Zone } from './board';
import { useGame } from './useGame';

const sel = (iid: string) => `[data-iid="${iid}"]`;
const RED = '#ef4444';
const BLUE = '#38bdf8';
const GOLD = '#fbbf24';

export function GamePage() {
  const code = useParams().code!.toUpperCase();
  const navigate = useNavigate();
  const me = useAuth((s) => s.user)!;
  const cards = useCatalog((s) => s.cards);
  const { tableView, toggleTableView } = useSettings();
  const is3d = tableView === '3d';
  const { room, game, error, pending, send } = useGame(code);

  const [attackers, setAttackers] = useState<Set<string>>(new Set());
  const [blocks, setBlocks] = useState<Record<string, string>>({}); // blocker -> attacker
  const [selectedBlocker, setSelectedBlocker] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(() => window.innerWidth >= 1280);
  const [dragging, setDragging] = useState<string | null>(null);
  const dropZone = useRef<HTMLDivElement>(null);

  // Press-and-drag combat targeting: hold on your creature, drag the arrow to the target, release to assign.
  const [aim, setAim] = useState<{ iid: string; mode: 'attack' | 'block'; x: number; y: number } | null>(null);
  const [aimVisible, setAimVisible] = useState(false);
  const suppressClick = useRef(false);
  const enemyAttackers = useRef<Set<string>>(new Set());
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!aim) return;
    const onMove = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - aim.x, e.clientY - aim.y) > 6) setAimVisible(true);
    };
    const onUp = (e: PointerEvent) => {
      const dragged = Math.hypot(e.clientX - aim.x, e.clientY - aim.y) > 6;
      setAim(null);
      setAimVisible(false);
      if (!dragged) return; // a plain click: handled by the card's onClick
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (aim.mode === 'attack') {
        if (el?.closest('[data-drop="opponent"]')) setAttackers((s) => new Set(s).add(aim.iid));
        return;
      }
      const target = el?.closest('[data-iid]')?.getAttribute('data-iid');
      if (target && enemyAttackers.current.has(target)) {
        setBlocks((b) => ({ ...b, [aim.iid]: target }));
        setSelectedBlocker(null);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [aim]);

  // Reset local combat selections whenever the phase or turn changes.
  useEffect(() => {
    setAttackers(new Set());
    setBlocks({});
    setSelectedBlocker(null);
  }, [game?.phase, game?.turn]);

  const split = (list: CardInstance[]) => ({
    lands: list.filter((c) => cards[c.code]?.type === 'land'),
    creatures: list.filter((c) => cards[c.code]?.type === 'creature'),
  });
  const mine = useMemo(() => split(game?.you.battlefield ?? []), [game, cards]); // eslint-disable-line react-hooks/exhaustive-deps
  const theirs = useMemo(() => split(game?.opponent.battlefield ?? []), [game, cards]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error)
    return (
      <Centered>
        <p className="mb-4 text-red-400">{error}</p>
        <Button onClick={() => navigate('/')}>Back to lobby</Button>
      </Centered>
    );
  if (!game || !room)
    return (
      <Centered>
        <Spinner label={room ? `Waiting for an opponent to join room ${code}…` : 'Connecting…'} />
        <Button variant="ghost" className="mt-4" onClick={() => navigate('/')}>Back to lobby</Button>
      </Centered>
    );

  enemyAttackers.current = new Set(theirs.creatures.filter((c) => c.attacking).map((c) => c.iid));
  const myTurn = game.activePlayerId === me.id;
  const myAction = game.awaitingPlayerId === me.id && !pending;
  const inMain = myTurn && (game.phase === 'main1' || game.phase === 'main2');

  // ---------------------------------------------------------------- hand
  const playAction = (c: CardInstance): GameAction | null => {
    const def = cards[c.code];
    if (!myAction || !inMain) return null;
    if (def.type === 'land') return game.you.landPlayed ? null : { type: 'play_land', iid: c.iid };
    return { type: 'cast', iid: c.iid };
  };
  const handHighlight = (c: CardInstance): Highlight => {
    if (!myAction || !inMain) return null;
    const def = cards[c.code];
    if (def.type === 'land') return game.you.landPlayed ? null : 'playable';
    return canAfford(def, game.you.manaPool, game.you.battlefield, cards) ? 'playable' : null;
  };
  const previewActions = (c: CardInstance): PreviewAction[] => {
    const action = playAction(c);
    if (!action) return [];
    const def = cards[c.code];
    return [{ label: def.type === 'land' ? 'Play land' : `Cast ${def.name}`, run: () => send(action), variant: 'success' }];
  };
  const dropOnBattlefield = (c: CardInstance) => {
    const action = playAction(c);
    if (action) send(action);
    else toast(myAction ? 'You cannot play that card now' : 'Wait for your turn', 'info');
  };

  // ---------------------------------------------------------------- battlefield
  const canAttackWith = (c: CardInstance) => !c.tapped && !c.summoningSick;
  const startAim = (c: CardInstance) => {
    if (!myAction) return undefined;
    const mode = game.phase === 'attack' && canAttackWith(c) ? 'attack' : game.phase === 'block' && !c.tapped ? 'block' : null;
    if (!mode) return undefined;
    return (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      setAim({ iid: c.iid, mode, x: e.clientX, y: e.clientY });
    };
  };
  const myCreatureClick = (c: CardInstance) => {
    if (!myAction) return undefined;
    const handler = myCreatureClickInner(c);
    return handler && (() => !suppressClick.current && handler());
  };
  const myCreatureClickInner = (c: CardInstance) => {
    if (game.phase === 'attack' && canAttackWith(c))
      return () =>
        setAttackers((s) => {
          const n = new Set(s);
          if (n.has(c.iid)) n.delete(c.iid);
          else n.add(c.iid);
          return n;
        });
    if (game.phase === 'block' && !c.tapped)
      return () => {
        if (blocks[c.iid]) return setBlocks(({ [c.iid]: _removed, ...rest }) => rest);
        setSelectedBlocker((s) => (s === c.iid ? null : c.iid));
      };
    return undefined;
  };
  const myCreatureHighlight = (c: CardInstance): Highlight => {
    if (c.attacking || attackers.has(c.iid)) return 'attacking';
    if (selectedBlocker === c.iid) return 'selected';
    if (blocks[c.iid]) return 'blocking';
    if (myAction && game.phase === 'attack' && canAttackWith(c)) return 'playable';
    if (myAction && game.phase === 'block' && !c.tapped) return 'playable';
    return null;
  };
  const theirCreatureClick = (c: CardInstance) =>
    myAction && game.phase === 'block' && selectedBlocker && c.attacking
      ? () => {
          setBlocks((b) => ({ ...b, [selectedBlocker]: c.iid }));
          setSelectedBlocker(null);
        }
      : undefined;
  const landClick = (c: CardInstance) => (myAction && inMain && !c.tapped ? () => send({ type: 'tap_land', iid: c.iid }) : undefined);

  // ---------------------------------------------------------------- combat arrows
  const arrows: ArrowSpec[] = [];
  if (game.phase === 'attack' && myTurn) for (const a of attackers) arrows.push({ from: sel(a), to: '[data-target="opponent"]', color: RED });
  if (game.phase === 'block') {
    const attacking = (myTurn ? mine : theirs).creatures.filter((c) => c.attacking);
    const blocked = new Set(Object.values(blocks));
    for (const a of attacking) if (!blocked.has(a.iid)) arrows.push({ from: sel(a.iid), to: `[data-target="${myTurn ? 'opponent' : 'me'}"]`, color: RED });
    for (const [b, a] of Object.entries(blocks)) arrows.push({ from: sel(b), to: sel(a), color: BLUE });
    if (selectedBlocker && !aimVisible) arrows.push({ from: sel(selectedBlocker), to: 'pointer', color: GOLD });
  }
  if (aim && aimVisible) arrows.push({ from: sel(aim.iid), to: 'pointer', color: aim.mode === 'attack' ? RED : GOLD });
  const arrowsRevision = [game.version, game.phase, [...attackers].join(), JSON.stringify(blocks), selectedBlocker, tableView, showLog, aimVisible && aim?.iid].join('|');

  // ---------------------------------------------------------------- status bar
  let prompt = '';
  let actions: ReactNode = null;
  if (game.status === 'playing') {
    if (!myAction && !pending) prompt = game.phase === 'block' && myTurn ? `${game.opponent.username} is choosing blockers…` : `${game.opponent.username} is playing…`;
    else if (inMain) {
      prompt = 'Drag a card onto the battlefield (or click it) to play it. Click lands to add mana.';
      actions = <Button onClick={() => send({ type: 'next_phase' })}>{game.phase === 'main1' ? '⚔️ Go to combat' : 'End turn ⏭'}</Button>;
    } else if (game.phase === 'attack') {
      prompt = 'Click your creatures, or drag an arrow from each one to your opponent, to attack.';
      actions = (
        <>
          <Button variant="danger" disabled={!attackers.size} onClick={() => send({ type: 'declare_attackers', attackers: [...attackers] })}>Attack with {attackers.size}</Button>
          <Button variant="ghost" onClick={() => send({ type: 'declare_attackers', attackers: [] })}>Skip</Button>
        </>
      );
    } else if (game.phase === 'block') {
      prompt = selectedBlocker ? 'Now click the attacker to block.' : 'Drag an arrow from your creature to an attacker (or click one, then the other).';
      actions = (
        <Button variant="success" onClick={() => send({ type: 'declare_blockers', blocks: Object.entries(blocks).map(([blocker, attacker]) => ({ blocker, attacker })) })}>
          {Object.keys(blocks).length ? `Confirm ${Object.keys(blocks).length} block(s)` : 'No blocks'}
        </Button>
      );
    }
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-neutral-950 text-neutral-100">
      {/* Game status: always at the top */}
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-neutral-800 bg-neutral-900/90 px-3 py-2">
        <PhaseTracker phase={game.phase} turn={game.turn} />
        <AnimatePresence mode="wait">
          <motion.p key={prompt} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="min-w-0 flex-1 truncate text-sm text-neutral-300">
            {pending ? '…' : prompt}
          </motion.p>
        </AnimatePresence>
        <div className="flex gap-2">{actions}</div>
        <div className="flex items-center gap-1 border-l border-neutral-800 pl-3">
          <IconButton label="Battle log" onClick={() => setShowLog((s) => !s)}>📜</IconButton>
          <IconButton label="Back to lobby" onClick={() => navigate('/')}>🏠</IconButton>
          {game.status === 'playing' && <IconButton label="Concede" onClick={() => confirm('Concede this game?') && send({ type: 'concede' })}>🏳️</IconButton>}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main ref={mainRef} className="flex min-w-0 flex-1 flex-col gap-1.5 p-2">
          {/* Opponent: compact box to the left of their hand */}
          <div className="flex shrink-0 items-start gap-2">
            <div data-drop="opponent">
              <PlayerBox player={game.opponent} active={!myTurn} awaiting={game.awaitingPlayerId === game.opponent.id} />
            </div>
            <div className="min-w-0 flex-1 overflow-visible">
              <OpponentHand count={game.opponent.handCount} />
            </div>
            <div className="hidden w-44 shrink-0 xl:block" />
          </div>

          {/* Table: flat in 2D, tilted in 3D */}
          <div className="relative min-h-0 flex-1" style={{ perspective: is3d ? 1100 : undefined }}>
            <motion.div
              animate={is3d ? { rotateX: 24, scale: 0.93, y: -6 } : { rotateX: 0, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 120, damping: 20 }}
              style={{ transformOrigin: '50% 65%', transformStyle: 'preserve-3d' }}
              className={`flex h-full flex-col rounded-xl ${is3d ? 'border border-amber-900/40 bg-[radial-gradient(ellipse_at_center,#1d3b33_0%,#0f1f1b_55%,#070b0a_100%)] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.9)]' : 'border border-neutral-800/80 bg-neutral-900/30'}`}
            >
              <section
                data-drop="opponent"
                className={`flex min-h-0 flex-1 flex-col justify-end gap-1.5 rounded-lg p-1.5 transition-colors ${aimVisible && aim?.mode === 'attack' ? 'bg-red-500/5 outline-2 outline-dashed outline-red-500/50' : ''}`}
              >
                <Zone cards={theirs.lands} lookup={cards} size="land" />
                <Zone
                  cards={theirs.creatures}
                  lookup={cards}
                  size="field"
                  lunge={10}
                  onClick={theirCreatureClick}
                  highlight={(c) => (c.attacking ? (selectedBlocker || (aimVisible && aim?.mode === 'block') ? 'target' : 'attacking') : null)}
                />
              </section>
              <div className="mx-6 h-px shrink-0 bg-gradient-to-r from-transparent via-neutral-700 to-transparent" />
              <section
                ref={dropZone}
                className={`flex min-h-0 flex-1 flex-col gap-1.5 rounded-lg p-1.5 transition-colors ${dragging ? 'bg-emerald-500/5 outline-2 outline-dashed outline-emerald-500/50' : ''}`}
              >
                <Zone cards={mine.creatures} lookup={cards} size="field" lunge={-10} onClick={myCreatureClick} onPointerDown={startAim} highlight={myCreatureHighlight} badge={(c) => (blocks[c.iid] ? '🛡' : undefined)} />
                <Zone cards={mine.lands} lookup={cards} size="land" onClick={landClick} highlight={(c) => (myAction && inMain && !c.tapped ? 'playable' : null)} empty="Drag a land here" />
              </section>
            </motion.div>
          </div>

          {/* Me: compact box to the left of my hand */}
          <div className="flex shrink-0 items-end gap-2">
            <PlayerBox player={game.you} active={myTurn} awaiting={game.awaitingPlayerId === me.id} you />
            <div className="flex min-w-0 flex-1 justify-center px-4 pt-1">
              {game.you.hand.map((c, i) => (
                <HandCard
                  key={c.iid}
                  instance={c}
                  card={cards[c.code]}
                  rotate={(i - (game.you.hand.length - 1) / 2) * 2}
                  highlight={handHighlight(c)}
                  previewActions={() => previewActions(c)}
                  dropZone={dropZone}
                  onDragChange={(d) => setDragging(d ? c.iid : null)}
                  onDrop={() => dropOnBattlefield(c)}
                />
              ))}
            </div>
            <div className="hidden w-44 shrink-0 xl:block" />
          </div>
        </main>

        <AnimatePresence initial={false}>
          {showLog && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 272, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="flex shrink-0 flex-col overflow-hidden border-l border-neutral-800 bg-neutral-900/70"
            >
              <div className="border-b border-neutral-800 px-3 py-2 font-display text-sm text-amber-300">Battle log · {code}</div>
              <div className="min-h-0 flex-1">
                <GameLog log={game.log} youId={me.id} />
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Floating 2D / 3D selector */}
      <button
        onClick={toggleTableView}
        className="fixed left-3 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-1 rounded-full border border-neutral-700 bg-neutral-900/95 p-1 text-xs font-bold shadow-xl"
        title="Switch table view"
      >
        {(['2d', '3d'] as const).map((v) => (
          <span key={v} className={`relative rounded-full px-3 py-1.5 ${tableView === v ? 'text-neutral-950' : 'text-neutral-400'}`}>
            {tableView === v && <motion.span layoutId="view-pill" className="absolute inset-0 rounded-full bg-amber-400" />}
            <span className="relative">{v.toUpperCase()}</span>
          </span>
        ))}
      </button>

      <ArrowsLayer arrows={arrows} revision={arrowsRevision} />
      <DamageVignette life={game.you.life} shakeRef={mainRef} />
      <GameOver won={game.winnerId === me.id} vsBot={!!room.vsBot} show={game.status === 'finished'} reason={game.endReason} onExit={() => navigate('/')} />
    </div>
  );
}

interface HandCardProps {
  instance: CardInstance;
  card: Card;
  rotate: number;
  highlight: Highlight;
  previewActions: () => PreviewAction[];
  dropZone: RefObject<HTMLDivElement | null>;
  onDragChange: (dragging: boolean) => void;
  onDrop: () => void;
}

/** Press to lift, drag to carry the card with the cursor, release over the battlefield to play it. A simple click opens the large preview. */
function HandCard({ instance, card, rotate, highlight, previewActions, dropZone, onDragChange, onDrop }: HandCardProps) {
  return (
    <motion.div
      layout
      initial={{ y: 60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      drag
      dragSnapToOrigin
      dragMomentum={false}
      dragElastic={1}
      whileTap={{ scale: 1.08, y: -14, zIndex: 50 }}
      whileDrag={{ scale: 1.12, rotate: 0, zIndex: 50, cursor: 'grabbing' }}
      onDragStart={() => onDragChange(true)}
      onDragEnd={(_, info) => {
        onDragChange(false);
        const r = dropZone.current?.getBoundingClientRect();
        if (r && info.point.x >= r.left && info.point.x <= r.right && info.point.y >= r.top && info.point.y <= r.bottom) onDrop();
      }}
      onTap={() => openPreview(card, previewActions())}
      className="relative -mx-[0.4rem] cursor-grab touch-none hover:z-20"
      style={{ rotate }}
      data-hand-iid={instance.iid}
    >
      <CardView card={card} size="hand" highlight={highlight} preview={false} hover={false} />
    </motion.div>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="rounded-md px-2 py-1 text-base transition hover:bg-neutral-800">
      {children}
    </button>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-neutral-950">
      <div className="flex flex-col items-center text-center">{children}</div>
    </div>
  );
}

/** When you lose life: red vignette flash and a short screen shake scaled by the damage. */
function DamageVignette({ life, shakeRef }: { life: number; shakeRef: RefObject<HTMLElement | null> }) {
  const hit = useHit(life);
  useEffect(() => {
    if (hit.id && shakeRef.current) animate(shakeRef.current, { ...shake(hit.amount, 2), y: [0, 2, -2, 1, -1, 0, 0] }, { duration: 0.4 });
  }, [hit, shakeRef]);
  if (!hit.id) return null;
  return (
    <motion.div
      key={hit.id}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-40 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgb(220_38_38/0.55)_100%)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, Math.min(0.5 + hit.amount * 0.1, 1), 0] }}
      transition={{ duration: 0.7, times: [0, 0.15, 1] }}
    />
  );
}

function GameOver({ show, won, vsBot, reason, onExit }: { show: boolean; won: boolean; vsBot: boolean; reason: string | null; onExit: () => void }) {
  const refresh = useWallet((s) => s.refresh);
  useEffect(() => {
    if (show) refresh().catch(() => undefined);
  }, [show, refresh]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-50 grid place-items-center bg-black/80 backdrop-blur-sm">
          <motion.div initial={{ scale: 0.7, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-10 text-center shadow-2xl">
            <p className="text-7xl">{won ? '🏆' : '💀'}</p>
            <h2 className={`mt-4 font-display text-5xl font-extrabold ${won ? 'text-amber-300' : 'text-red-400'}`}>{won ? 'Victory!' : 'Defeat'}</h2>
            <p className="mt-2 text-neutral-400">{reason}</p>
            <p className="mt-4 text-amber-300">+{vsBot ? (won ? 50 : 10) : won ? 100 : 25} 🪙</p>
            <Button className="mt-6" onClick={onExit}>Back to lobby</Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
