import { Flag, House, ScrollText } from 'lucide-react';
import { AnimatePresence, animate, motion } from 'motion/react';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { Card, CardInstance, Square } from '../../shared/api/types';
import { ABILITY_LABEL, attackLabel, formatDice, liveBonusDice, perkOf, TERRAIN_META, isDeploySquare, isHostileSpell, key, spellTargets, unitOptions, type UnitActions, type UnitOrder } from '../../shared/game/board';
import { canAfford, canAffordCost } from '../../shared/game/mana';
import { playSfx } from '../../shared/audio/sfx';
import { useAuth } from '../../shared/store/auth';
import { useCatalog } from '../../shared/store/catalog';
import { useSettings } from '../../shared/store/settings';
import { useWallet } from '../../shared/store/wallet';
import { openPreview, type PreviewAction, type PreviewLive } from '../../shared/ui/CardPreview';
import { CardView, type Highlight } from '../../shared/ui/CardView';
import { shake, useHit } from '../../shared/ui/fx';
import { Button, CoinIcon, Spinner } from '../../shared/ui/primitives';
import { uiArt } from '../../shared/ui/art';
import { SoundButton } from '../../shared/ui/SoundButton';
import { Embers, Scene } from '../../shared/ui/Scene';
import { toast } from '../../shared/ui/toast';
import { GameLog, LandsPanel, OpponentHand, PlayerBox, MatchClock, TurnBanner, TurnTracker } from './board';
import { cellUnderPointer, TacticsBoard, type FoeArrow } from './TacticsBoard';
import { DiceTray } from './DiceTray';
import { ArrowsLayer } from './ArrowsLayer';
import { BattleFx, type BattleFxHandle } from './fx/BattleFx';
import { useDelayedGame, useGame, useGrab } from './useGame';

const DiceOverlay = lazy(() => import('./DiceOverlay'));
const Board3D = lazy(() => import('./Board3D'));
// Fetch the three.js chunks up front so the first dice roll is not late (the board waits only DICE_SUSPENSE_MS).
const preload3d = () => void Promise.all([import('./DiceOverlay'), import('./Board3D')]);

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
  const { room, game: liveGame, error, pending, send } = useGame(code);
  const { foeGrab, sendGrab } = useGrab(code);
  // The board lags a little behind the server while 3D dice roll for an attack.
  const fx = useRef<BattleFxHandle>(null);
  const { game, lagging } = useDelayedGame(liveGame, fx);
  const [showLog, setShowLog] = useState(() => window.innerWidth >= 1280);
  const [dragging, setDragging] = useState<CardInstance | null>(null);
  /** A land being dragged is over a valid drop zone (board or lands zone) */
  const [landTarget, setLandTarget] = useState(false);
  // Snapped deploy square while a creature from the hand hovers the board
  const [deploySnap, setDeploySnap] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  // "Play" from the preview: the card floats with the cursor and an arrow until you click a square.
  const [placing, setPlacing] = useState<CardInstance | null>(null);
  /** Move/attack picked from the large preview: the board waits for a square */
  const [order, setOrder] = useState<UnitOrder | null>(null);
  /** The opponent's attack being rolled: shown as an arrow from attacker to target */
  const [foeArrow, setFoeArrow] = useState<FoeArrow | null>(null);
  const suppressInspectUntil = useRef(0);
  useEffect(preload3d, []);
  /** A card flying across the screen: back to the hand (cancelled placement) or into the lands zone */
  const [returning, setReturning] = useState<{ card: Card; from: { x: number; y: number }; to: { x: number; y: number }; id: number; iid?: string; land?: boolean } | null>(null);
  const lastPointer = useRef({ x: 0, y: 0 });
  const placingApi = useRef<{ snap: (c: CardInstance, p: { x: number; y: number }) => string | null; commit: (c: CardInstance, k: string) => void } | null>(null);
  useEffect(() => {
    const track = (e: PointerEvent) => (lastPointer.current = { x: e.clientX, y: e.clientY });
    window.addEventListener('pointermove', track, { passive: true });
    return () => window.removeEventListener('pointermove', track);
  }, []);
  useEffect(() => {
    if (!placing) return;
    const finish = (k: string | null) => {
      // Invalid square: nothing is played, the card simply settles back into the hand.
      if (k) placingApi.current?.commit(placing, k);
      setPlacing(null);
      setDeploySnap(null);
    };
    const move = (e: PointerEvent) => {
      const k = placingApi.current?.snap(placing, { x: e.clientX, y: e.clientY }) ?? null;
      setDeploySnap((cur) => (cur === k ? cur : k));
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      // Right click (or any non-primary button) cancels, like Esc
      finish(e.button === 0 ? (placingApi.current?.snap(placing, { x: e.clientX, y: e.clientY }) ?? null) : null);
    };
    const keydown = (e: KeyboardEvent) => e.key === 'Escape' && finish(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('keydown', keydown);
    // Arm the click on the next tick so the press on "Play" itself does not count.
    const t = setTimeout(() => window.addEventListener('pointerdown', down, true), 0);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('pointerdown', down, true);
    };
  }, [placing]); // eslint-disable-line react-hooks/exhaustive-deps
  // Let the Nexus explosion play before the result screen.
  const [showGameOver, setShowGameOver] = useState(false);
  useEffect(() => {
    if (game?.status !== 'finished') return setShowGameOver(false);
    const t = setTimeout(() => setShowGameOver(true), 2300);
    return () => clearTimeout(t);
  }, [game?.status]);
  const liveRoll = liveGame?.lastRoll;
  useEffect(() => {
    if (!liveRoll || liveRoll.kind !== 'attack' || liveRoll.playerId === me.id || !liveRoll.target) return;
    setFoeArrow({ iid: liveRoll.iid, target: liveRoll.target, seq: liveRoll.seq });
    const t = setTimeout(() => setFoeArrow((a) => (a?.seq === liveRoll.seq ? null : a)), 2800);
    return () => clearTimeout(t);
  }, [liveRoll?.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!returning) return;
    const t = setTimeout(() => setReturning(null), returning.land ? 700 : 450);
    return () => clearTimeout(t);
  }, [returning]);

  if (error)
    return (
      <Centered>
        <p className="mb-4 text-lg text-foe">{error}</p>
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
  const myAction = game.awaitingPlayerId === me.id && !pending && !lagging;
  /** Card from the hand currently carried over the board (dragged or placed via Play) */
  const carried = dragging ?? placing;
  const lands = (list: CardInstance[]) => list.filter((c) => cards[c.code]?.type === 'land');
  const occupied = new Set([key(game.you.nexus), key(game.opponent.nexus), ...[...game.you.battlefield, ...game.opponent.battlefield].filter((c) => c.pos).map((c) => key(c.pos!))]);

  // ---------------------------------------------------------------- hand
  const handHighlight = (c: CardInstance): Highlight => {
    if (!myAction) return null;
    const def = cards[c.code];
    if (def.type === 'land') return game.you.landPlayed ? null : 'playable';
    if (def.spell && !spellTargets(game, cards, def.spell).length) return null;
    return canAfford(def, game.you.manaPool, game.you.battlefield, cards) ? 'playable' : null;
  };
  const deploy = (c: CardInstance, at: Square | null) => {
    if (!at) return toast('Your first two rows are full', 'info');
    send({ type: 'cast', iid: c.iid, ...at });
  };
  /** Preview buttons: "Play" only when the card can really be played now, otherwise a discreet reason. */
  const previewFor = (c: CardInstance): { actions: PreviewAction[]; note: string | null } => {
    const def = cards[c.code];
    if (!myTurn) return { actions: [], note: 'You can play cards on your turn.' };
    if (!myAction) return { actions: [], note: null };
    if (def.type === 'land') {
      if (game.you.landPlayed) return { actions: [], note: 'You already played a land this turn.' };
      return {
        actions: [
          {
            label: 'Play',
            run: () => {
              const r = document.querySelector(`[data-hand-iid="${c.iid}"]`)?.getBoundingClientRect();
              playLand(c, r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : lastPointer.current);
            },
            variant: 'success',
          },
        ],
        note: null,
      };
    }
    if (!canAfford(def, game.you.manaPool, game.you.battlefield, cards)) return { actions: [], note: `Not enough mana to play it (${def.manaCost}).` };
    if (def.spell) {
      if (!spellTargets(game, cards, def.spell).length) return { actions: [], note: 'No valid target for it right now.' };
      return { actions: [{ label: 'Cast', run: () => setPlacing(c), variant: isHostileSpell(def.spell) ? 'danger' : 'success' }], note: null };
    }
    if (!freeDeploySquares().length) return { actions: [], note: 'Your first two rows are full.' };
    return { actions: [{ label: 'Play', run: () => setPlacing(c), variant: 'success' }], note: null };
  };
  /** Large view of a hand card; the rest of the hand is shown below and ← / → browse it. */
  const openHandPreview = (i: number) => {
    const hand = game.you.hand;
    const p = previewFor(hand[i]);
    openPreview(cards[hand[i].code], p.actions, p.note, { cards: hand.map((c) => cards[c.code]), index: i, resolve: (j) => previewFor(hand[j]) });
  };
  const freeDeploySquares = () => {
    const out: string[] = [];
    for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) if (isDeploySquare(game.you.homeRow, { x, y }) && !occupied.has(key({ x, y }))) out.push(key({ x, y }));
    return out;
  };
  /** Squares a hand card can go to: free deploy squares for creatures, targets for spells */
  const validFor = (c: CardInstance): string[] => {
    const def = cards[c.code];
    if (def.spell) return spellTargets(game, cards, def.spell);
    return def.type === 'creature' ? freeDeploySquares() : [];
  };
  placingApi.current = {
    // Click-to-place is strict: the pointer must be on (or right next to) a valid square.
    snap: (c, p) => cellUnderPointer(p.x, p.y, validFor(c))?.key ?? null,
    commit: (c, k) => {
      const [x, y] = k.split(',').map(Number);
      suppressInspect();
      deploy(c, { x, y });
    },
  };
  const overLandZone = (point: { x: number; y: number }) =>
    document.elementsFromPoint(point.x, point.y).some((el) => el.closest('[data-drop="lands"], [data-board-area]') && !el.closest('[data-hand-iid]'));
  const dragOverBoard = (c: CardInstance, point: { x: number; y: number }) => {
    if (cards[c.code].type === 'land') {
      const t = myAction && !game!.you.landPlayed && overLandZone(point);
      setLandTarget((cur) => (cur === t ? cur : t));
      return;
    }
    if (!myAction || cards[c.code].type === 'land') return;
    const snap = cellUnderPointer(point.x, point.y, validFor(c))?.key ?? null;
    setDeploySnap((cur) => (cur === snap ? cur : snap));
  };
  /** Play a land: the card flies from `from` into your lands zone (it never occupies a square). */
  const playLand = (c: CardInstance, from: { x: number; y: number }) => {
    const r = document.querySelector('[data-drop="lands"]')?.getBoundingClientRect();
    if (r) setReturning({ card: cards[c.code], from, to: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, id: Date.now(), iid: c.iid, land: true });
    send({ type: 'play_land', iid: c.iid });
  };
  const dropFromHand = (c: CardInstance, point: { x: number; y: number }) => {
    setDeploySnap(null);
    setLandTarget(false);
    if (!myAction) return toast('Wait for your turn', 'info');
    const def = cards[c.code];
    if (def.type === 'creature' || def.type === 'spell') {
      const snap = cellUnderPointer(point.x, point.y, validFor(c))?.key;
      if (!snap) return;
      const [x, y] = snap.split(',').map(Number);
      suppressInspect();
      return deploy(c, { x, y });
    }
    const sq = cellAt(point.x, point.y);
    if (def.type === 'land') {
      if (game.you.landPlayed) return toast('You already played a land this turn', 'info');
      // Dropped anywhere on the board (2D or 3D) or on the lands zone
      if (overLandZone(point)) playLand(c, point);
      return;
    }
    if (!sq) return;
    if (!isDeploySquare(game.you.homeRow, sq) || occupied.has(key(sq))) return toast('Deploy on a free square of your first two rows', 'info');
    deploy(c, sq);
  };

  // ---------------------------------------------------------------- board
  // The click that ends a drag or an order lands on whatever token is under the pointer (often the enemy you
  // just attacked): it must not open that token's card.
  const suppressInspect = () => (suppressInspectUntil.current = performance.now() + 400);
  const inspect = (unit: CardInstance, mine: boolean) => {
    if (performance.now() < suppressInspectUntil.current) return;
    const def = cards[unit.code];
    const ability = def.unit?.ability;
    const actions: PreviewAction[] = [];
    let note: string | undefined;
    if (mine && !myAction) note = myTurn ? 'Wait for the current action to finish.' : 'Your units act only on your turn.';
    else if (mine && unit.summoningSick) note = 'This unit just arrived: it can act next turn.';
    else if (mine) {
      const { reach, targets } = unitOptions(game, cards, unit);
      if (reach.size) actions.push({ label: `Move (${unit.movesLeft * 5} ft)`, run: () => setOrder({ iid: unit.iid, kind: 'move' }) });
      if (targets.size) actions.push({ label: `Attack (${attackLabel(def.unit!.attack, liveBonusDice(game, def, unit))})`, run: () => setOrder({ iid: unit.iid, kind: 'attack' }), variant: 'danger' });
      if (ability) {
        const affordable = canAffordCost(ability.cost, game.you.manaPool, game.you.battlefield, cards);
        if (unit.abilityUsed) note = 'Ability already used this turn.';
        else if (!affordable) note = `Not enough mana for the ability (${ability.cost}).`;
        else actions.push({ label: `${ABILITY_LABEL[ability.kind]} ${formatDice(ability.dice)} (${ability.cost})`, run: () => send({ type: 'ability', iid: unit.iid }), variant: 'success' });
      }
      if (!actions.length && !note) note = 'No movement left and no target in reach.';
    }
    // The card shows the token's real attack right now (empower bonuses, terrain perk) and its current HP.
    const perk = perkOf(game, def, unit);
    const live: PreviewLive = {
      hp: unit.hp,
      bonus: [
        ...unit.bonusDice.map((d) => ({ ...d, why: 'empowered' })),
        ...(perk === 'attack' ? [{ count: 1, sides: 4, why: `${TERRAIN_META[def.unit!.terrain!.type].label.toLowerCase()} perk` }] : []),
      ],
      rangeBonus: perk === 'range' && def.unit!.range > 1 ? 1 : 0,
    };
    openPreview(def, actions, note, null, live);
  };

  // Per unit: does it still have something to do this turn? (bright border) Otherwise it is shown spent (dull).
  const unitActions: Record<string, UnitActions> = {};
  for (const u of game.you.battlefield) {
    if (!u.pos) continue;
    if (u.summoningSick) {
      unitActions[u.iid] = { drag: false, any: false };
      continue;
    }
    const { reach, targets } = unitOptions(game, cards, u);
    const ab = cards[u.code].unit?.ability;
    const abilityReady = !!ab && !u.abilityUsed && canAffordCost(ab.cost, game.you.manaPool, game.you.battlefield, cards);
    const drag = reach.size > 0 || targets.size > 0;
    unitActions[u.iid] = { drag, any: drag || abilityReady };
  }

  const carriedSpell = carried ? cards[carried.code].spell : undefined;
  const boardProps = {
    busy: lagging,
    unitActions,
    spellAim: carriedSpell && myAction ? { keys: new Set(spellTargets(game, cards, carriedSpell)), hostile: isHostileSpell(carriedSpell), over: deploySnap } : null,
    game,
    cards,
    myAction,
    deployHint: !!carried && cards[carried.code].type === 'creature',
    deployPreview: carried && deploySnap && cards[carried.code].type === 'creature' ? { card: cards[carried.code], key: deploySnap } : null,
    onMove: (u: CardInstance, to: Square) => {
      suppressInspect();
      void send({ type: 'move', iid: u.iid, ...to });
    },
    onAttack: (u: CardInstance, target: Square) => {
      suppressInspect();
      void send({ type: 'attack', iid: u.iid, ...target });
    },
    onInspect: inspect,
    order: myAction ? order : null,
    foeArrow,
    onGrab: sendGrab,
    foeGrab,
    onOrderEnd: () => {
      suppressInspect();
      setOrder(null);
    },
  };

  // ---------------------------------------------------------------- status bar
  let prompt = '';
  if (game.status === 'playing') {
    if (!myTurn) prompt = `${game.opponent.username} is playing…`;
    else if (carriedSpell) prompt = isHostileSpell(carriedSpell) ? 'Drop the spell on a red target. Right click or Esc cancels.' : 'Drop the spell on one of your units (green). Right click or Esc cancels.';
    else prompt = 'Drag cards onto the board. Drag your units to move or attack. Click a unit for its ability.';
  }

  const landDrag = !!dragging && cards[dragging.code].type === 'land';
  return (
    <div className="relative isolate flex h-dvh flex-col overflow-hidden" onContextMenu={(e) => e.preventDefault()}>
      <Scene src={uiArt('bg-arena')} dim={0.4} embers={false} position="50% 60%" />
      {/* Game status: always at the top */}
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-5 max-md:gap-2 max-md:px-2 bg-[linear-gradient(180deg,rgb(16_20_36/0.97),rgb(8_11_21/0.92))] px-5 shadow-[0_1px_0_#9c7433,0_2px_0_#05070e,0_8px_20px_rgb(0_0_0/0.5)]">
        <TurnTracker turn={game.turn} mine={myTurn} name={game.opponent.username} />
        {game.clock && <div className="hidden sm:block"><MatchClock clock={game.clock} /></div>}
        <AnimatePresence mode="wait">
          <motion.p key={prompt} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="hidden min-w-0 flex-1 truncate text-center text-[0.9rem] text-parchment/85 md:block">
            {prompt}
          </motion.p>
        </AnimatePresence>
        <div className="ml-auto flex shrink-0 items-center gap-1 max-md:gap-0">
          <ViewSwitch view={tableView} onToggle={toggleTableView} />
          <SoundButton />
          <span className="max-md:hidden">
            <IconButton label="Battle log" active={showLog} onClick={() => setShowLog((s) => !s)}><ScrollText className="h-5 w-5" /></IconButton>
          </span>
          {game.status === 'playing' && <IconButton label="Concede" onClick={() => confirm('Concede this game?') && send({ type: 'concede' })}><Flag className="h-5 w-5" /></IconButton>}
          <IconButton label="Back to lobby" onClick={() => navigate('/')}><House className="h-5 w-5" /></IconButton>
        </div>
      </header>

      <main ref={mainRef} className="flex min-h-0 flex-1 gap-3 px-3 pt-2 max-md:grid max-md:grid-cols-2 max-md:grid-rows-[auto_minmax(0,1fr)_auto] max-md:gap-2 max-md:px-2 xl:gap-5 xl:px-5">
        {/* Left column: the enemy on top, you at the bottom, lands beside each */}
        <aside className="z-10 flex w-[11.5rem] shrink-0 flex-col gap-2.5 pb-3 pt-1 max-md:contents xl:w-[13.5rem]">
          <PlayerBox player={game.opponent} active={!myTurn && game.status === 'playing'} awaiting={game.awaitingPlayerId === game.opponent.id} />
          <div className="max-md:hidden">
            <LandsPanel lands={lands(game.opponent.battlefield)} lookup={cards} />
          </div>
          <div data-drop="lands" className={`mt-auto rounded-lg transition-[background-color,outline-color] max-md:order-4 max-md:mb-2 ${landDrag ? `-m-1.5 p-1.5 outline-2 outline-dashed ${landTarget ? 'bg-[#6ff0b0]/25 outline-[#6ff0b0]' : 'bg-gold/10 outline-gold/60'}` : ''}`}>
            {landDrag && <p className="mb-1 text-center text-[0.8rem] font-bold text-gold">Drop your land here</p>}
            <LandsPanel lands={lands(game.you.battlefield)} lookup={cards} onTap={myAction ? (l) => send({ type: 'tap_land', iid: l.iid }) : undefined} />
          </div>
          <PlayerBox player={game.you} active={myTurn && game.status === 'playing'} awaiting={game.awaitingPlayerId === me.id} you />
        </aside>

        {/* Center: opponent hand, board, your hand */}
        <div className="flex min-w-0 flex-1 flex-col max-md:order-3 max-md:col-span-2">
          <div className="max-md:hidden">
            <OpponentHand count={game.opponent.handCount} />
          </div>
          <div data-board-area className={`relative grid min-h-0 flex-1 place-items-center ${is3d ? '' : 'p-[10px]'}`}>
            {is3d ? (
              <Suspense fallback={<Spinner label="Setting the table…" />}>
                <Board3D {...boardProps} />
              </Suspense>
            ) : (
              <TacticsBoard {...boardProps} />
            )}
          </div>
          <div className="relative z-20 flex h-[clamp(6rem,20.5vh,12.6rem)] shrink-0 justify-center px-4 pt-2">
              {game.you.hand.map((c, i) => (
                <HandCard
                  key={c.iid}
                  instance={c}
                  card={cards[c.code]}
                  offset={i - (game.you.hand.length - 1) / 2}
                  count={game.you.hand.length}
                  highlight={handHighlight(c)}
                  onOpen={() => openHandPreview(i)}
                  active={carried?.iid === c.iid}
                  dimmed={!!carried && carried.iid !== c.iid}
                  onDragChange={(d) => setDragging(d ? c : null)}
                  onDragMove={(point) => dragOverBoard(c, point)}
                  hidden={!!returning?.land && returning.iid === c.iid}
                  onDrop={(point) => dropFromHand(c, point)}
                />
              ))}
          </div>
        </div>

        {/* Right column: battle log, dice tray and the button that ends the turn */}
        <aside className={`z-10 flex shrink-0 flex-col justify-end gap-3 pb-4 pt-1 transition-[width] duration-300 max-md:order-5 max-md:w-full max-md:pb-2 ${showLog ? 'w-[11.5rem] xl:w-[15.5rem]' : 'w-[9.5rem] xl:w-[11rem]'}`}>
          {showLog && (
            <motion.section initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} className={`${SIDE_PANEL} flex min-h-0 flex-1 flex-col max-md:hidden`}>
              <h2 className="px-3 pb-1 pt-2.5 font-display text-[0.9rem] font-bold text-gold">Battle log</h2>
              <div className="min-h-0 flex-1">
                <GameLog log={game.log} youId={me.id} />
              </div>
            </motion.section>
          )}
          <section className={`${SIDE_PANEL} grid min-h-[8.5rem] max-md:hidden shrink-0 place-items-center p-3`}>
            <DiceTray roll={game.lastRoll} mineId={me.id} cards={cards} game={game} />
          </section>
          <EndTurn mine={myTurn} disabled={!myAction || game.status !== 'playing'} idle={myAction && !Object.values(unitActions).some((a) => a.any) && !game.you.hand.some((c) => handHighlight(c))} onEnd={() => send({ type: 'end_turn' })} />
        </aside>
      </main>

      {/* A hand card being played (dragged or via "Play") stays in the hand; an arrow points where it will go */}
      {carried && (
        <ArrowsLayer
          arrows={[
            {
              from: `[data-hand-iid="${carried.iid}"]`,
              to: deploySnap && !is3d ? `[data-board-cell="${deploySnap}"]` : 'pointer',
              color: deploySnap && carriedSpell && isHostileSpell(carriedSpell) ? '#ff5d55' : deploySnap || (dragging && landTarget) ? '#6ff0b0' : '#ecc877',
            },
          ]}
          revision={`${carried.iid}|${deploySnap}|${landTarget}`}
        />
      )}
      <AnimatePresence>
        {returning && (
          <motion.div
            key={returning.id}
            className="pointer-events-none fixed left-0 top-0 z-50"
            initial={{ x: returning.from.x - 48, y: returning.from.y - 70, scale: 0.9, opacity: 0.95 }}
            animate={
              returning.land
                ? { x: returning.to.x - 48, y: returning.to.y - 70, scale: 0.35, opacity: 0, rotate: -8 }
                : { x: returning.to.x - 48, y: returning.to.y - 70, scale: 0.8, opacity: 0.2 }
            }
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          >
            <CardView card={returning.card} size="hand" preview={false} hover={false} />
          </motion.div>
        )}
      </AnimatePresence>
      <Suspense fallback={null}>
        <DiceOverlay roll={liveGame?.lastRoll ?? null} mineId={me.id} />
      </Suspense>
      <BattleFx ref={fx} cards={cards} />
      <TurnBanner turn={game.turn} mine={myTurn} playing={game.status === 'playing'} foe={game.opponent.username} />
      <DamageVignette life={game.you.life} shakeRef={mainRef} />
      <GameOver won={game.winnerId === me.id} vsBot={!!room.vsBot} show={showGameOver} reason={game.endReason} onExit={() => navigate('/')} />
    </div>
  );
}

interface HandCardProps {
  instance: CardInstance;
  card: Card;
  /** Position in the fan: 0 = centre card, negative to the left */
  offset: number;
  count: number;
  highlight: Highlight;
  /** Open the large preview (with the rest of the hand) */
  onOpen: () => void;
  /** This card is being played (dragged or "Play" pressed): it stays lifted in the hand */
  active: boolean;
  /** Another card is being played: fade this one */
  dimmed: boolean;
  onDragChange: (dragging: boolean) => void;
  onDragMove: (point: { x: number; y: number }) => void;
  /** The card left the hand (a land flying into the lands zone) */
  hidden: boolean;
  /** Viewport point where the press was released */
  onDrop: (point: { x: number; y: number }) => void;
}

const HAND_DRAG_THRESHOLD = 6;

/**
 * A card in your hand. Pressing and dragging does not move the card: it stays (lifted) in the hand while an
 * arrow points at where it will be played, like "Play" in the preview. A press without movement opens the preview.
 */
function HandCard({ instance, card, offset, count, highlight, onOpen, active, dimmed, onDragChange, onDragMove, hidden, onDrop }: HandCardProps) {
  // A press can outlive several renders (the turn may start while you hold the card): always call the latest handlers
  const live = useRef({ onDragMove, onDrop });
  useEffect(() => {
    live.current = { onDragMove, onDrop };
  });
  const press = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const x0 = e.clientX;
    const y0 = e.clientY;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) > HAND_DRAG_THRESHOLD) {
        dragging = true;
        document.body.style.cursor = 'grabbing';
        onDragChange(true);
        playSfx('pick');
      }
      if (dragging) live.current.onDragMove({ x: ev.clientX, y: ev.clientY });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      document.body.style.cursor = '';
      if (!dragging) return onOpen();
      onDragChange(false);
      live.current.onDrop({ x: ev.clientX, y: ev.clientY });
    };
    const cancel = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      document.body.style.cursor = '';
      if (dragging) onDragChange(false);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  };
  // Fan: outer cards lean out and sink a little; big hands overlap more
  const rotate = offset * Math.min(3, 16 / count);
  const sink = offset * offset * Math.min(1.3, 9 / count);
  const natural = count > 6 ? -Math.min(3.6, 0.4 + (count - 6) * 0.55) : -0.35;
  // On narrow screens the cards overlap as much as needed to fit the row (card width = 5/7 of the hand height)
  const overlap = `min(${natural}rem, calc((100% - 1rem) / ${count * 2} - clamp(5.6rem, 18.5vh, 11.5rem) * 5 / 14))`;
  return (
    <motion.div
      layout
      initial={{ y: 160, opacity: 0, rotate: 12 }}
      animate={
        hidden
          ? { y: sink, opacity: 0, scale: 0.6 }
          : active
            ? { y: -34, opacity: 1, scale: 1.1, rotate: 0, zIndex: 50 }
            : { y: highlight ? sink - 6 : sink, opacity: dimmed ? 0.45 : 1, scale: 1, rotate, zIndex: 0 }
      }
      whileHover={active || dimmed ? undefined : { y: -30, scale: 1.3, rotate: 0, zIndex: 40 }}
      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
      onPointerDown={press}
      style={{ marginInline: overlap, transformOrigin: '50% 100%' }}
      className={`relative h-fit touch-none ${active ? 'cursor-grabbing' : 'cursor-grab'}`}
      data-hand-iid={instance.iid}
    >
      <CardView card={card} size="hand" highlight={active ? 'playable' : highlight} preview={false} hover={false} />
    </motion.div>
  );
}

const SIDE_PANEL = 'rounded-xl bg-[linear-gradient(180deg,rgb(18_23_41/0.9),rgb(9_12_23/0.9))] shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.5),0_10px_20px_rgb(0_0_0/0.5)]';

function IconButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} aria-pressed={active} className={`grid h-10 w-10 place-items-center rounded-md transition hover:bg-white/10 hover:text-gold max-md:w-8 ${active ? 'text-gold' : 'text-mist'}`}>
      {children}
    </button>
  );
}

/** 2D / 3D table switch */
function ViewSwitch({ view, onToggle }: { view: '2d' | '3d'; onToggle: () => void }) {
  return (
    <button onClick={onToggle} title="Switch table view" className="panel-inset mr-1 flex items-center rounded-lg p-1 text-[0.8rem] font-extrabold">
      {(['2d', '3d'] as const).map((v) => (
        <span key={v} className={`relative rounded-md px-3 py-1 transition-colors max-md:px-2 ${view === v ? 'text-[#2a1a05]' : 'text-mist'}`}>
          {view === v && <motion.span layoutId="view-pill" className="absolute inset-0 rounded-md bg-gradient-to-b from-[#fdeebd] to-[#c98f3a]" />}
          <span className="relative">{v.toUpperCase()}</span>
        </span>
      ))}
    </button>
  );
}

/** Big stone at the bottom right. It breathes when there is nothing left to do this turn. */
function EndTurn({ mine, disabled, idle, onEnd }: { mine: boolean; disabled: boolean; idle: boolean; onEnd: () => void }) {
  return (
    <div className="relative shrink-0">
      {mine && idle && <span className="absolute inset-0 rounded-xl shadow-[0_0_30px_8px_rgb(255_205_95/0.8)] [animation:pulse-glow_1.4s_ease-in-out_infinite]" />}
      <motion.button
        type="button"
        disabled={disabled}
        onClick={onEnd}
        whileTap={{ scale: 0.96 }}
        className={`btn relative w-full rounded-xl py-4 font-display text-lg font-black tracking-wide ${mine ? 'btn-gold' : 'btn-ghost text-mist'} ${mine && disabled ? 'saturate-50' : ''}`}
      >
        {mine ? 'End turn' : 'Enemy turn'}
      </motion.button>
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate grid min-h-dvh place-items-center">
      <Scene src={uiArt('bg-arena')} dim={0.45} />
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
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} className="fixed inset-0 z-50 overflow-hidden bg-night">
          <motion.img
            src={uiArt(won ? 'bg-victory' : 'bg-defeat')}
            alt=""
            initial={{ scale: 1.15 }}
            animate={{ scale: 1 }}
            transition={{ duration: 9, ease: 'easeOut' }}
            onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(7_9_18/0.15),rgb(7_9_18/0.35)_45%,rgb(7_9_18/0.95))]" />
          <Embers count={won ? 34 : 18} color={won ? '#ffd77a' : '#ff6a4a'} />
          <div className="absolute inset-x-0 bottom-[9%] flex flex-col items-center px-6 text-center">
            <motion.h2
              initial={{ scale: 2.2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.35, type: 'spring', stiffness: 170, damping: 17 }}
              className={`font-display text-[clamp(4rem,12vw,9rem)] font-black leading-none tracking-[0.04em] ${won ? 'text-metal' : 'text-[#ff8b7a] [text-shadow:0_0_40px_rgb(255_50_30/0.6),0_4px_0_#2a0705,0_8px_24px_#000]'}`}
            >
              {won ? 'Victory' : 'Defeat'}
            </motion.h2>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="flex flex-col items-center">
              <div className="rule-gold my-4 w-72" />
              <p className="text-lg text-parchment">{reason}</p>
              <p className="mt-3 flex items-center gap-2 text-2xl font-bold text-gold">
                <CoinIcon /> +{vsBot ? (won ? 50 : 10) : won ? 100 : 25} coins
              </p>
              <Button size="lg" className="mt-7" onClick={onExit}>Back to lobby</Button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
