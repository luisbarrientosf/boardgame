import { AnimatePresence, animate, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { Card, CardInstance, Square } from '../../shared/api/types';
import { ABILITY_LABEL, DEPLOY_SORT, formatDice, isDeploySquare, key } from '../../shared/game/board';
import { canAfford, canAffordCost } from '../../shared/game/mana';
import { useAuth } from '../../shared/store/auth';
import { useCatalog } from '../../shared/store/catalog';
import { useSettings } from '../../shared/store/settings';
import { useWallet } from '../../shared/store/wallet';
import { openPreview, type PreviewAction } from '../../shared/ui/CardPreview';
import { CardView, type Highlight } from '../../shared/ui/CardView';
import { shake, useHit } from '../../shared/ui/fx';
import { Button, Spinner } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { GameLog, OpponentHand, PlayerBox, TurnTracker, Zone } from './board';
import { DiceTray, nearestCell, TacticsBoard } from './TacticsBoard';
import { useGame } from './useGame';

/** Square under a viewport point (board cells and tokens carry data-cell="x,y"). */
const cellAt = (x: number, y: number): Square | null => {
  // elementsFromPoint looks through the dragged card and any hand card overlapping the board edge.
  const hit = document.elementsFromPoint(x, y).find((el) => el.closest('[data-cell]') && !el.closest('[data-hand-iid]'));
  const k = (hit?.closest('[data-cell]') as HTMLElement | null)?.dataset.cell;
  if (!k) return null;
  const [cx, cy] = k.split(',').map(Number);
  return { x: cx, y: cy };
};

export function GamePage() {
  const code = useParams().code!.toUpperCase();
  const navigate = useNavigate();
  const me = useAuth((s) => s.user)!;
  const cards = useCatalog((s) => s.cards);
  const { tableView, toggleTableView } = useSettings();
  const is3d = tableView === '3d';
  const { room, game, error, pending, send } = useGame(code);
  const [showLog, setShowLog] = useState(() => window.innerWidth >= 1440);
  const [dragging, setDragging] = useState<CardInstance | null>(null);
  // Snapped deploy square while a creature from the hand hovers the board
  const [deploySnap, setDeploySnap] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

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

  const myTurn = game.activePlayerId === me.id;
  const myAction = game.awaitingPlayerId === me.id && !pending;
  const lands = (list: CardInstance[]) => list.filter((c) => cards[c.code]?.type === 'land');
  const occupied = new Set([key(game.you.nexus), key(game.opponent.nexus), ...[...game.you.battlefield, ...game.opponent.battlefield].filter((c) => c.pos).map((c) => key(c.pos!))]);

  /** Free deploy square closest to the front, center columns first. */
  const bestDeploySquare = (): Square | null => {
    const forward = game.you.homeRow === 0 ? 1 : -1;
    for (const depth of [1, 0]) {
      const y = game.you.homeRow + forward * depth;
      for (const x of DEPLOY_SORT) if (!occupied.has(key({ x, y }))) return { x, y };
    }
    return null;
  };

  // ---------------------------------------------------------------- hand
  const handHighlight = (c: CardInstance): Highlight => {
    if (!myAction) return null;
    const def = cards[c.code];
    if (def.type === 'land') return game.you.landPlayed ? null : 'playable';
    return canAfford(def, game.you.manaPool, game.you.battlefield, cards) ? 'playable' : null;
  };
  const deploy = (c: CardInstance, at: Square | null) => {
    if (!at) return toast('Your first two rows are full', 'info');
    send({ type: 'cast', iid: c.iid, ...at });
  };
  const previewActions = (c: CardInstance): PreviewAction[] => {
    if (!myAction) return [];
    const def = cards[c.code];
    if (def.type === 'land') return game.you.landPlayed ? [] : [{ label: 'Play land', run: () => send({ type: 'play_land', iid: c.iid }), variant: 'success' }];
    return [{ label: `Deploy ${def.name}`, run: () => deploy(c, bestDeploySquare()), variant: 'success' }];
  };
  const freeDeploySquares = () => {
    const out: string[] = [];
    for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) if (isDeploySquare(game.you.homeRow, { x, y }) && !occupied.has(key({ x, y }))) out.push(key({ x, y }));
    return out;
  };
  const dragOverBoard = (c: CardInstance, point: { x: number; y: number }) => {
    if (!myAction || cards[c.code].type !== 'creature') return;
    const snap = nearestCell(point.x, point.y, freeDeploySquares())?.key ?? null;
    setDeploySnap((cur) => (cur === snap ? cur : snap));
  };
  const dropFromHand = (c: CardInstance, point: { x: number; y: number }) => {
    setDeploySnap(null);
    if (!myAction) return toast('Wait for your turn', 'info');
    const def = cards[c.code];
    if (def.type === 'creature') {
      const snap = nearestCell(point.x, point.y, freeDeploySquares())?.key;
      if (!snap) return;
      const [x, y] = snap.split(',').map(Number);
      return deploy(c, { x, y });
    }
    const sq = cellAt(point.x, point.y);
    if (def.type === 'land') {
      if (game.you.landPlayed) return toast('You already played a land this turn', 'info');
      if (sq || document.elementsFromPoint(point.x, point.y).some((el) => el.closest('[data-drop="lands"]'))) send({ type: 'play_land', iid: c.iid });
      return;
    }
    if (!sq) return;
    if (!isDeploySquare(game.you.homeRow, sq) || occupied.has(key(sq))) return toast('Deploy on a free square of your first two rows', 'info');
    deploy(c, sq);
  };

  // ---------------------------------------------------------------- board
  const inspect = (unit: CardInstance, mine: boolean) => {
    const def = cards[unit.code];
    const ability = def.unit?.ability;
    const actions: PreviewAction[] = [];
    if (mine && ability && myAction && !unit.summoningSick) {
      const affordable = canAffordCost(ability.cost, game.you.manaPool, game.you.battlefield, cards);
      if (!unit.abilityUsed && affordable)
        actions.push({ label: `✦ ${ABILITY_LABEL[ability.kind]} ${formatDice(ability.dice)} (${ability.cost})`, run: () => send({ type: 'ability', iid: unit.iid }), variant: 'success' });
    }
    openPreview(def, actions);
  };
  const landClick = (c: CardInstance) => (myAction && !c.tapped ? () => send({ type: 'tap_land', iid: c.iid }) : undefined);

  // ---------------------------------------------------------------- status bar
  let prompt = '';
  if (game.status === 'playing') {
    if (!myTurn) prompt = `${game.opponent.username} is playing…`;
    else prompt = 'Drag a creature onto your first two rows to deploy it. Drag your units to move (green) or attack (red). Click a unit for its ability.';
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-neutral-950 text-neutral-100">
      {/* Game status: always at the top */}
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-neutral-800 bg-neutral-900/90 px-3 py-2">
        <TurnTracker turn={game.turn} mine={myTurn} name={game.opponent.username} />
        <AnimatePresence mode="wait">
          <motion.p key={prompt} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="min-w-0 flex-1 truncate text-sm text-neutral-300">
            {pending ? '…' : prompt}
          </motion.p>
        </AnimatePresence>
        {myTurn && game.status === 'playing' && (
          <Button disabled={!myAction} onClick={() => send({ type: 'end_turn' })}>
            End turn ⏭
          </Button>
        )}
        <div className="flex items-center gap-1 border-l border-neutral-800 pl-3">
          <IconButton label="Battle log" onClick={() => setShowLog((s) => !s)}>📜</IconButton>
          <IconButton label="Back to lobby" onClick={() => navigate('/')}>🏠</IconButton>
          {game.status === 'playing' && <IconButton label="Concede" onClick={() => confirm('Concede this game?') && send({ type: 'concede' })}>🏳️</IconButton>}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main ref={mainRef} className="flex min-w-0 flex-1 gap-3 p-2 pl-16">
          {/* Left column: each player's compact box sits level with their hand; lands in between */}
          <aside className="flex w-44 shrink-0 flex-col gap-2 overflow-hidden">
            <PlayerBox player={game.opponent} active={!myTurn} awaiting={game.awaitingPlayerId === game.opponent.id} />
            <div className="min-h-0">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-neutral-600">{game.opponent.username}'s lands</p>
              <Zone cards={lands(game.opponent.battlefield)} lookup={cards} size="land" empty="No lands" />
            </div>
            <div
              data-drop="lands"
              className={`mt-auto min-h-0 rounded-lg p-1 transition-colors ${dragging && cards[dragging.code].type === 'land' ? 'bg-emerald-500/10 outline-2 outline-dashed outline-emerald-500/50' : ''}`}
            >
              <p className="mb-1 text-[10px] uppercase tracking-wide text-neutral-600">Your lands · click to tap</p>
              <Zone cards={lands(game.you.battlefield)} lookup={cards} size="land" onClick={landClick} highlight={(c) => (myAction && !c.tapped ? 'playable' : null)} empty="Drag a land here" />
            </div>
            <PlayerBox player={game.you} active={myTurn} awaiting={game.awaitingPlayerId === me.id} you />
          </aside>

          {/* Center: opponent hand, board, your hand */}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <OpponentHand count={game.opponent.handCount} />
            <div className="relative grid min-h-0 flex-1 place-items-center" style={{ perspective: is3d ? 1200 : undefined }}>
              <motion.div
                className="grid h-full w-full place-items-center"
                animate={is3d ? { rotateX: 28, scale: 0.92, y: -8 } : { rotateX: 0, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                style={{ transformOrigin: '50% 60%', transformStyle: 'preserve-3d' }}
              >
                <TacticsBoard
                  game={game}
                  cards={cards}
                  myAction={myAction}
                  deployHint={!!dragging && cards[dragging.code].type === 'creature'}
                  deployPreview={dragging && deploySnap && cards[dragging.code].type === 'creature' ? { card: cards[dragging.code], key: deploySnap } : null}
                  onMove={(u, to) => send({ type: 'move', iid: u.iid, ...to })}
                  onAttack={(u, target) => send({ type: 'attack', iid: u.iid, ...target })}
                  onInspect={inspect}
                />
              </motion.div>
            </div>
            <div className="flex shrink-0 justify-center px-4 pt-1">
              {game.you.hand.map((c, i) => (
                <HandCard
                  key={c.iid}
                  instance={c}
                  card={cards[c.code]}
                  rotate={(i - (game.you.hand.length - 1) / 2) * 2}
                  highlight={handHighlight(c)}
                  previewActions={() => previewActions(c)}
                  onDragChange={(d) => setDragging(d ? c : null)}
                  onDragMove={(point) => dragOverBoard(c, point)}
                  morphed={dragging?.iid === c.iid && !!deploySnap}
                  onDrop={(point) => dropFromHand(c, point)}
                />
              ))}
            </div>
          </div>

          {/* Right column: dice tray */}
          <aside className="hidden w-44 shrink-0 flex-col justify-center rounded-lg border border-neutral-800/70 bg-neutral-900/40 p-3 lg:flex">
            <p className="mb-2 text-center text-[10px] uppercase tracking-wide text-neutral-600">Dice tray</p>
            <DiceTray roll={game.lastRoll} mineId={me.id} cards={cards} game={game} />
          </aside>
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
  onDragChange: (dragging: boolean) => void;
  onDragMove: (point: { x: number; y: number }) => void;
  /** Hovering a valid square: the card turns into the token preview on the board */
  morphed: boolean;
  /** Viewport point where the card was released */
  onDrop: (point: { x: number; y: number }) => void;
}

/** Press to lift, drag to carry the card with the cursor, release over a deploy square (creature) or your lands (land) to play it. A simple click opens the large preview. */
function HandCard({ instance, card, rotate, highlight, previewActions, onDragChange, onDragMove, morphed, onDrop }: HandCardProps) {
  // The card follows the cursor, so the release always lands on it: ignore the tap that ends a drag.
  const dragged = useRef(false);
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
      onTapStart={() => (dragged.current = false)}
      onDragStart={() => {
        dragged.current = true;
        onDragChange(true);
      }}
      onDrag={(e, info) => onDragMove('clientX' in e ? { x: e.clientX, y: e.clientY } : { x: info.point.x - window.scrollX, y: info.point.y - window.scrollY })}
      onDragEnd={(e, info) => {
        onDragChange(false);
        const point = 'clientX' in e ? { x: e.clientX, y: e.clientY } : { x: info.point.x - window.scrollX, y: info.point.y - window.scrollY };
        onDrop(point);
      }}
      onTap={() => !dragged.current && openPreview(card, previewActions())}
      className="relative -mx-[0.4rem] cursor-grab touch-none hover:z-20"
      style={{ rotate }}
      data-hand-iid={instance.iid}
    >
      <motion.div animate={morphed ? { scale: 0.35, opacity: 0 } : { scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
        <CardView card={card} size="hand" highlight={highlight} preview={false} hover={false} />
      </motion.div>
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
