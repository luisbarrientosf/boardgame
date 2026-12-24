import { Flag, House, ScrollText, Shield, Swords } from 'lucide-react';
import { AnimatePresence, animate, motion } from 'motion/react';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { Card, CardInstance, GameView } from '../../shared/api/types';
import { abilityReady, abilityTargets, attackLabel, castTargets, isDeclared, isHostileSpell, key, liveBonusDice, needsTarget, unitOptions, type UnitActions, type UnitOrder } from '../../shared/game/board';
import { abilityName } from '../../shared/game/cardText';
import { canAfford, canAffordCost } from '../../shared/game/mana';
import { playSfx } from '../../shared/audio/sfx';
import { t } from '../../shared/i18n';
import { endReasonText } from '../../shared/i18n/log';
import { useAuth } from '../../shared/store/auth';
import { useCatalog } from '../../shared/store/catalog';
import { useSettings } from '../../shared/store/settings';
import { useWallet } from '../../shared/store/wallet';
import { openPreviewSet, type PreviewAction } from '../../shared/ui/CardPreview';
import { CardView, type Highlight } from '../../shared/ui/CardView';
import { shake, useHit } from '../../shared/ui/fx';
import { Button, CoinIcon, Spinner } from '../../shared/ui/primitives';
import { uiArt } from '../../shared/ui/art';
import { SettingsButton } from '../../shared/ui/SettingsPanel';
import { SoundButton } from '../../shared/ui/SoundButton';
import { Embers, Scene } from '../../shared/ui/Scene';
import { toast } from '../../shared/ui/toast';
import { CountDown, GameLog, GraveyardZone, LandsPanel, LibraryPile, MatchClock, OpponentHand, PhaseTrack, PlayerBox, TurnBanner, TurnTracker } from './board';
import { squareOf, type BoardProps } from './boardInput';
import { lookOf } from '../../shared/dice/skins';
import { DEFAULT_COSMETICS } from '../../shared/store/profile';
import { squareAt, TacticsBoard } from './TacticsBoard';
import { DiceTray } from './DiceTray';
import { ArrowsLayer } from './ArrowsLayer';
import { BattleFx, type BattleFxHandle } from './fx/BattleFx';
import { useDelayedGame, useGame, useGrab } from './useGame';

const DiceOverlay = lazy(() => import('./DiceOverlay'));
const Board3D = lazy(() => import('./Board3D'));
// Fetch the three.js chunks up front so the first dice roll is not late (the board waits only DICE_SUSPENSE_MS).
const preload3d = () => void Promise.all([import('./DiceOverlay'), import('./Board3D')]);

export function GamePage() {
  const code = useParams().code!.toUpperCase();
  const navigate = useNavigate();
  const me = useAuth((s) => s.user)!;
  const cards = useCatalog((s) => s.cards);
  const { tableView, toggleTableView, autoPass } = useSettings();
  const is3d = tableView === '3d';
  const { room, game: liveGame, inbox, error, pending, send } = useGame(code);
  const { foeGrab, sendGrab } = useGrab(code);
  // The board lags a little behind the server while 3D dice roll for an attack.
  const fx = useRef<BattleFxHandle>(null);
  const { game, lagging, strike } = useDelayedGame(liveGame, inbox, fx);
  const [showLog, setShowLog] = useState(() => window.innerWidth >= 1280);
  const [dragging, setDragging] = useState<CardInstance | null>(null);
  /** A land being dragged is over a valid drop zone (board or lands zone) */
  const [landTarget, setLandTarget] = useState(false);
  // Snapped deploy square while a creature from the hand hovers the board
  const [deploySnap, setDeploySnap] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  // "Play" from the preview: the card floats with the cursor and an arrow until you click a square.
  const [placing, setPlacing] = useState<CardInstance | null>(null);
  /** Move, attack or ability picked from the large preview: the board waits for a square */
  const [order, setOrder] = useState<UnitOrder | null>(null);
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
    const timer = setTimeout(() => window.addEventListener('pointerdown', down, true), 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('pointerdown', down, true);
    };
  }, [placing]); // eslint-disable-line react-hooks/exhaustive-deps
  // Let the Nexus explosion play before the result screen.
  const [showGameOver, setShowGameOver] = useState(false);
  useEffect(() => {
    if (game?.status !== 'finished') return setShowGameOver(false);
    const timer = setTimeout(() => setShowGameOver(true), 2300);
    return () => clearTimeout(timer);
  }, [game?.status]);
  useEffect(() => {
    if (!returning) return;
    const timer = setTimeout(() => setReturning(null), returning.land ? 700 : 450);
    return () => clearTimeout(timer);
  }, [returning]);

  if (error)
    return (
      <Centered>
        <p className="mb-4 text-lg text-foe">{error}</p>
        <Button onClick={() => navigate('/')}>{t('Back to lobby')}</Button>
      </Centered>
    );
  if (!game || !room)
    return (
      <Centered>
        <Spinner label={room ? t('Waiting for an opponent to join room {code}…', { code }) : t('Connecting…')} />
        <Button variant="ghost" className="mt-4" onClick={() => navigate('/')}>{t('Back to lobby')}</Button>
      </Centered>
    );

  /** Dice and card back each player brought to this match (spec 011) */
  const cosmeticsOf = (id: string) => room.players.find((p) => p.userId === id)?.cosmetics ?? DEFAULT_COSMETICS;
  const mine = cosmeticsOf(me.id);
  const theirs = cosmeticsOf(game.opponent.id);
  const looks = { mine: lookOf(mine.diceSkin, true), foe: lookOf(theirs.diceSkin, false) };

  const myTurn = game.activePlayerId === me.id;
  const awaited = game.awaitingPlayerId === me.id;
  const myAction = game.awaitingPlayerId === me.id && !pending && !lagging;
  /** Card from the hand currently carried over the board (dragged or placed via Play) */
  const carried = dragging ?? placing;
  const lands = (list: CardInstance[]) => list.filter((c) => cards[c.code]?.type === 'land');
  const inCombat = game.phase === 'combat';
  const affordable = (def: Card) => canAfford(def, game.you.manaPool, game.you.battlefield, cards);
  /** In combat only spells can be played; the rest waits for a main phase */
  const rightTime = (def: Card) => !inCombat || def.type === 'spell';

  // ---------------------------------------------------------------- hand
  /** Could it be played in the current state of the match? (even while an action is on its way) */
  const playable = (c: CardInstance): boolean => {
    if (!awaited) return false;
    const def = cards[c.code];
    if (!rightTime(def)) return false;
    if (def.type === 'land') return !game.you.landPlayed;
    return affordable(def) && castTargets(game, cards, def).length > 0;
  };
  const handHighlight = (c: CardInstance): Highlight => (myAction && playable(c) ? 'playable' : null);
  const cast = (c: CardInstance, k: string) => {
    suppressInspect();
    void send({ type: 'cast', iid: c.iid, ...squareOf(k) });
  };
  /** Squares a hand card can go to right now */
  const validFor = (c: CardInstance): Set<string> => new Set(myAction && rightTime(cards[c.code]) ? castTargets(game, cards, cards[c.code]) : []);
  /** Preview buttons: "Play" only when the card can really be played now, otherwise a discreet reason. */
  const previewFor = (c: CardInstance): { actions: PreviewAction[]; note: string | null } => {
    const def = cards[c.code];
    if (!myAction) return { actions: [], note: awaited ? null : t(inCombat ? 'Wait for your priority to respond.' : 'You can play cards on your turn.') };
    if (!rightTime(def)) return { actions: [], note: t('In combat you can only respond with spells and abilities.') };
    if (def.type === 'land') {
      if (game.you.landPlayed) return { actions: [], note: t('You already played a land this turn.') };
      return {
        actions: [
          {
            label: t('Play'),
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
    if (!affordable(def)) return { actions: [], note: t('Not enough mana to play it.') };
    if (!castTargets(game, cards, def).length) return { actions: [], note: t(def.type === 'spell' ? 'No valid target for it right now.' : def.type === 'weapon' ? 'You need a creature to carry it.' : 'There is no free square for it.') };
    if (def.spell?.effect === 'draw') return { actions: [{ label: t('Cast'), run: () => cast(c, key(game.you.nexus)), variant: 'success' }], note: null };
    return { actions: [{ label: t(def.spell ? 'Cast' : def.weapon ? 'Equip' : 'Play'), run: () => setPlacing(c), variant: def.spell && isHostileSpell(def.spell) ? 'danger' : 'success' }], note: null };
  };
  /** Large view of a hand card; the rest of the hand is shown below and ← / → browse it. */
  const openHandPreview = (i: number) => {
    const hand = game.you.hand;
    openPreviewSet({ cards: hand.map((c) => cards[c.code]), index: i, resolve: (j) => previewFor(hand[j]) });
  };
  /** The legal square under a screen point for a hand card, or nothing (no snapping to another square) */
  const aimAt = (c: CardInstance, p: { x: number; y: number }) => {
    const k = squareAt(p.x, p.y);
    return k && validFor(c).has(k) ? k : null;
  };
  placingApi.current = { snap: aimAt, commit: cast };
  const overLandZone = (point: { x: number; y: number }) =>
    document.elementsFromPoint(point.x, point.y).some((el) => el.closest('[data-drop="lands"], [data-board-area]') && !el.closest('[data-hand-iid]'));
  const dragOverBoard = (c: CardInstance, point: { x: number; y: number }) => {
    if (cards[c.code].type === 'land') setLandTarget(myAction && !inCombat && !game.you.landPlayed && overLandZone(point));
    else setDeploySnap(aimAt(c, point));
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
    if (!myAction) return toast(t('Wait for your turn'), 'info');
    const def = cards[c.code];
    if (!rightTime(def)) return toast(t('In combat you can only respond with spells and abilities.'), 'info');
    if (def.type === 'land') {
      if (game.you.landPlayed) return toast(t('You already played a land this turn.'), 'info');
      // Dropped anywhere on the board (2D or 3D) or on the lands zone
      if (overLandZone(point)) playLand(c, point);
      return;
    }
    // Cards without a target can be dropped anywhere on the board
    const k = def.spell?.effect === 'draw' && overLandZone(point) ? key(game.you.nexus) : aimAt(c, point);
    if (!k) return;
    if (!affordable(def)) return toast(t('Not enough mana to play it.'), 'info');
    cast(c, k);
  };

  // ---------------------------------------------------------------- board
  // The click that ends a drag or an order lands on whatever token is under the pointer (often the enemy you
  // just attacked): it must not open that token's card.
  const suppressInspect = () => (suppressInspectUntil.current = performance.now() + 400);
  const abilityUsable = (u: CardInstance) => {
    const ability = cards[u.code].unit?.ability;
    return !!ability && abilityReady(game, cards, u) && canAffordCost(ability.cost, game.you.manaPool, game.you.battlefield, cards);
  };
  /** Buttons and note of one of the pieces on the board, as shown in the large preview */
  const unitPreview = (unit: CardInstance, mine: boolean): { actions: PreviewAction[]; note: string | null; unit: CardInstance } => {
    const def = cards[unit.code];
    const ability = def.unit?.ability;
    const actions: PreviewAction[] = [];
    const say = (text: string) => ({ actions, note: t(text), unit });
    if (!mine) return { actions, note: null, unit };
    if (!myAction) return awaited ? say('Wait for the current action to finish.') : say('Your units act on your turn, or when you have priority.');
    const { reach, targets } = unitOptions(game, cards, unit);
    if (reach.size) actions.push({ label: `${t('Move')} (${unit.movesLeft})`, run: () => setOrder({ iid: unit.iid, kind: 'move' }) });
    if (targets.size) actions.push({ label: `${t('Attack')} (${attackLabel(def.unit!.attack, liveBonusDice(unit), unit.live?.attack)})`, run: () => setOrder({ iid: unit.iid, kind: 'attack' }), variant: 'danger' });
    if (game.phase === 'main1' && isDeclared(game, unit.iid)) actions.push({ label: t('Cancel attack'), run: () => send({ type: 'cancel_attack', iid: unit.iid }), variant: 'ghost' });
    if (abilityUsable(unit))
      actions.push({
        label: abilityName(ability!.kind),
        run: () => (needsTarget(def) ? setOrder({ iid: unit.iid, kind: 'ability' }) : void send({ type: 'ability', iid: unit.iid })),
        variant: 'success',
      });
    else if (ability) {
      if (unit.abilityUsed) return say('Ability already used this turn.');
      if (!canAffordCost(ability.cost, game.you.manaPool, game.you.battlefield, cards)) return say('Not enough mana for its ability.');
      if (needsTarget(def) && !abilityTargets(game, cards, unit).length) return say('Its ability has no target in range right now.');
    }
    if (actions.length) return { actions, note: null, unit };
    if (def.type === 'artifact') return { actions, note: null, unit };
    return say(unit.summoningSick ? 'This unit just arrived: it can act next turn.' : inCombat ? 'It has nothing to respond with.' : 'It has nothing left to do this turn.');
  };
  /** Large view of a piece; the arrows go through everything on the board, its own side first */
  const inspect = (unit: CardInstance, mine: boolean) => {
    if (performance.now() < suppressInspectUntil.current) return;
    const side = (p: GameView['opponent'], own: boolean) => p.battlefield.filter((u) => u.pos).map((u) => ({ u, own }));
    const all = mine ? [...side(game.you, true), ...side(game.opponent, false)] : [...side(game.opponent, false), ...side(game.you, true)];
    openPreviewSet({ cards: all.map(({ u }) => cards[u.code]), index: all.findIndex(({ u }) => u.iid === unit.iid), resolve: (i) => unitPreview(all[i].u, all[i].own) });
  };

  // Per unit: does it still have something to do this turn? (bright border) Otherwise it is shown spent (dull).
  const unitActions: Record<string, UnitActions> = {};
  for (const u of game.you.battlefield) {
    if (!u.pos) continue;
    const { reach, targets } = unitOptions(game, cards, u);
    const drag = reach.size > 0 || targets.size > 0;
    unitActions[u.iid] = { drag, any: drag || abilityUsable(u) };
  }

  const carriedCard = carried ? cards[carried.code] : undefined;
  const hostileCard = !!carriedCard?.spell && isHostileSpell(carriedCard.spell);
  const boardProps: BoardProps = {
    busy: lagging,
    unitActions,
    aim: carried && carriedCard!.type !== 'land' ? { card: carriedCard!, keys: affordable(carriedCard!) ? validFor(carried) : new Set(), hostile: hostileCard, over: deploySnap } : null,
    game,
    cards,
    myAction,
    strike,
    onMove: (u, to) => {
      suppressInspect();
      void send({ type: 'move', iid: u.iid, ...to });
    },
    onAttack: (u, target) => {
      suppressInspect();
      void send({ type: 'attack', iid: u.iid, ...target });
    },
    onAbility: (u, target) => {
      suppressInspect();
      void send({ type: 'ability', iid: u.iid, ...target });
    },
    onInspect: inspect,
    order: myAction ? order : null,
    onGrab: sendGrab,
    foeGrab,
    onOrderEnd: () => {
      suppressInspect();
      setOrder(null);
    },
  };

  /** Is there any spell or ability you could answer with right now? */
  const canRespond = myAction && (game.you.hand.some((c) => handHighlight(c)) || Object.values(unitActions).some((a) => a.any));

  // ---------------------------------------------------------------- status bar
  let prompt = '';
  if (game.status === 'playing') {
    if (game.resolving) prompt = t('The attacks are being resolved…');
    else if (inCombat) prompt = awaited ? t('Respond with a spell or an ability, or pass.') : t('{player} may respond…', { player: game.opponent.username });
    else if (!myTurn) prompt = t('{player} is playing…', { player: game.opponent.username });
    else if (order?.kind === 'ability') prompt = t('Choose the target of the ability. Right click or Esc cancels.');
    else if (hostileCard) prompt = t('Drop it on a red target. Right click or Esc cancels.');
    else if (carriedCard && carriedCard.type !== 'land') prompt = t('Drop it on a green square. Right click or Esc cancels.');
    else if (game.phase === 'main2') prompt = t('Second main phase: use the movement you have left and play cards.');
    else if (game.attacks.length) prompt = t('Attacks declared. Press Attack! to start the combat.');
    else prompt = t('Drag cards onto the board. Drag your units to move or declare attacks.');
  }

  const awaitedAttacks = game.attacks.length;
  const landDrag = !!dragging && cards[dragging.code].type === 'land';
  return (
    <div className="game-table relative isolate flex h-dvh flex-col overflow-hidden" onContextMenu={(e) => e.preventDefault()}>
      <Scene src={uiArt('bg-arena')} dim={0.4} embers={false} position="50% 60%" />
      {/* Game status: always at the top */}
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-5 narrow:h-12 narrow:gap-2 narrow:px-2 short:h-11 short:gap-3 short:px-3 bg-[linear-gradient(180deg,rgb(16_20_36/0.97),rgb(8_11_21/0.92))] px-5 shadow-[0_1px_0_#9c7433,0_2px_0_#05070e,0_8px_20px_rgb(0_0_0/0.5)]">
        <TurnTracker turn={game.turn} mine={myTurn} name={game.opponent.username} />
        {game.status === 'playing' && <PhaseTrack phase={game.phase} mine={myTurn} />}
        <div className="hidden lg:block"><MatchClock clock={game.clock} /></div>
        <AnimatePresence mode="wait">
          <motion.p key={prompt} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="hidden min-w-0 flex-1 truncate text-center text-[0.9rem] text-parchment/85 lg:block short:hidden">
            {prompt}
          </motion.p>
        </AnimatePresence>
        <div className="ml-auto flex shrink-0 items-center gap-1 narrow:gap-0">
          {/* On phones the table view and the volume are in the settings */}
          <span className="contents narrow:hidden">
            <span className="contents short:max-[43.99rem]:hidden">
              <ViewSwitch view={tableView} onToggle={toggleTableView} />
            </span>
            <span className="contents short:hidden">
              <SoundButton />
            </span>
          </span>
          <SettingsButton />
          <span className="narrow:hidden short:hidden">
            <IconButton label={t('Battle log')} active={showLog} onClick={() => setShowLog((s) => !s)}><ScrollText className="h-5 w-5" /></IconButton>
          </span>
          {game.status === 'playing' && <IconButton label={t('Concede')} onClick={() => confirm(t('Concede this game?')) && send({ type: 'concede' })}><Flag className="h-5 w-5" /></IconButton>}
          <IconButton label={t('Back to lobby')} onClick={() => navigate('/')}><House className="h-5 w-5" /></IconButton>
        </div>
      </header>

      <main ref={mainRef} className="flex min-h-0 flex-1 gap-3 px-3 pt-2 narrow:grid narrow:grid-cols-2 narrow:grid-rows-[auto_minmax(0,1fr)_auto] narrow:gap-2 narrow:px-2 short:grid short:grid-cols-[clamp(7.4rem,19vw,10rem)_calc(100dvh-3.4rem)_minmax(0,1fr)] short:grid-rows-[minmax(0,1fr)_auto] short:gap-x-2 short:gap-y-1 short:px-2 short:pt-1 xl:gap-5 xl:px-5">
        {/* Left column: the enemy on top, you at the bottom, lands beside each */}
        <aside className="z-10 flex w-[11.5rem] shrink-0 flex-col gap-2.5 pb-3 pt-1 narrow:contents short:row-span-2 short:w-full short:gap-1.5 short:pb-1.5 xl:w-[13.5rem]">
          <PlayerBox player={game.opponent} back={theirs.cardBack} active={!myTurn && game.status === 'playing'} awaiting={game.awaitingPlayerId === game.opponent.id} />
          <div className="narrow:hidden short:hidden">
            <LandsPanel lands={lands(game.opponent.battlefield)} lookup={cards} />
            <div className="mt-2.5 flex gap-2.5">
              <LibraryPile count={game.opponent.libraryCount} back={theirs.cardBack} />
              <GraveyardZone cards={game.opponent.graveyard} lookup={cards} mine={false} />
            </div>
          </div>
          <div className="mt-auto flex gap-2.5 narrow:hidden short:hidden">
            <LibraryPile count={game.you.libraryCount} back={mine.cardBack} />
            <GraveyardZone cards={game.you.graveyard} lookup={cards} mine />
          </div>
          <div data-drop="lands" className={`rounded-lg short:mt-auto transition-[background-color,outline-color] narrow:order-4 narrow:mb-2 ${landDrag ? `-m-1.5 p-1.5 outline-2 outline-dashed ${landTarget ? 'bg-[#6ff0b0]/25 outline-[#6ff0b0]' : 'bg-gold/10 outline-gold/60'}` : ''}`}>
            {landDrag && <p className="mb-1 text-center text-[0.8rem] font-bold text-gold">{t('Drop your land here')}</p>}
            <LandsPanel lands={lands(game.you.battlefield)} lookup={cards} onTap={myAction ? (l) => send({ type: 'tap_land', iid: l.iid }) : undefined} />
          </div>
          <PlayerBox player={game.you} back={mine.cardBack} active={myTurn && game.status === 'playing'} awaiting={game.awaitingPlayerId === me.id} you />
        </aside>

        {/* Center: opponent hand, board, your hand */}
        <div className="flex min-w-0 flex-1 flex-col narrow:order-3 narrow:col-span-2 short:contents">
          <div className="narrow:hidden short:hidden">
            <OpponentHand count={game.opponent.handCount} back={theirs.cardBack} />
          </div>
          <div data-board-area className={`relative grid touch-none min-h-0 min-w-0 flex-1 place-items-center short:col-start-2 short:row-span-2 short:row-start-1 ${is3d ? '' : 'p-[10px]'}`}>
            {is3d ? (
              <Suspense fallback={<Spinner label={t('Setting the table…')} />}>
                <Board3D {...boardProps} />
              </Suspense>
            ) : (
              <TacticsBoard {...boardProps} />
            )}
          </div>
          <div className="relative z-20 flex h-[calc(var(--hand-h)+1.6rem)] shrink-0 items-start justify-center px-3 pt-3 narrow:px-0 short:col-start-3 short:row-start-1 short:h-auto short:items-center short:px-0 short:pt-0">
              {game.you.hand.map((c, i) => (
                <HandCard
                  key={c.iid}
                  instance={c}
                  card={cards[c.code]}
                  index={i}
                  count={game.you.hand.length}
                  highlight={handHighlight(c)}
                  playable={playable(c)}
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
        <aside className={`z-10 flex shrink-0 flex-col justify-end gap-3 pb-4 pt-1 transition-[width] duration-300 narrow:order-5 narrow:w-full narrow:pb-2 short:col-start-3 short:row-start-2 short:w-full short:pb-1.5 ${showLog ? 'w-[11.5rem] xl:w-[15.5rem]' : 'w-[9.5rem] xl:w-[11rem]'}`}>
          {showLog && (
            <motion.section initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} className={`${SIDE_PANEL} flex min-h-0 flex-1 flex-col narrow:hidden short:hidden`}>
              <h2 className="px-3 pb-1 pt-2.5 font-display text-[0.9rem] font-bold text-gold">{t('Battle log')}</h2>
              <div className="min-h-0 flex-1">
                <GameLog log={game.log} youId={me.id} />
              </div>
            </motion.section>
          )}
          <section className={`${SIDE_PANEL} grid min-h-[8.5rem] narrow:hidden short:hidden shrink-0 place-items-center p-3`}>
            <DiceTray roll={game.lastRoll} mineId={me.id} cards={cards} game={game} looks={looks} />
          </section>
          <TurnControls
            game={liveGame ?? game}
            mine={myTurn}
            awaited={awaited}
            busy={!myAction}
            attacks={awaitedAttacks}
            idle={myAction && !canRespond}
            onCombat={() => send({ type: 'combat' })}
            onPass={() => send({ type: 'pass' })}
            onEnd={() => send({ type: 'end_turn' })}
          />
        </aside>
      </main>

      {/* A hand card being played (dragged or via "Play") stays in the hand; an arrow points where it will go */}
      {carried && (
        <ArrowsLayer
          arrows={[
            {
              from: `[data-hand-iid="${carried.iid}"]`,
              to: deploySnap && !is3d ? `[data-board-cell="${deploySnap}"]` : 'pointer',
              color: deploySnap && hostileCard ? '#ff5d55' : deploySnap || (dragging && landTarget) ? '#6ff0b0' : '#ecc877',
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
        <DiceOverlay roll={liveGame?.lastRoll ?? null} mineId={me.id} looks={looks} />
      </Suspense>
      <BattleFx ref={fx} cards={cards} />
      <ResponseBar game={game} awaited={awaited && !lagging} attacker={myTurn} canRespond={canRespond} autoPass={autoPass} pending={pending} onPass={() => send({ type: 'pass' })} />
      <TurnBanner turn={game.turn} mine={myTurn} playing={game.status === 'playing'} foe={game.opponent.username} />
      <DamageVignette life={game.you.life} shakeRef={mainRef} />
      <GameOver won={game.winnerId === me.id} vsBot={!!room.vsBot} show={showGameOver} reason={endReasonText(game.endReason)} onExit={() => navigate('/')} />
    </div>
  );
}

interface HandCardProps {
  instance: CardInstance;
  card: Card;
  /** Position in the hand, from the left */
  index: number;
  count: number;
  highlight: Highlight;
  /** It can be played right now; otherwise it is drawn faded */
  playable: boolean;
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

/**
 * A card in your hand. Pressing and dragging does not move the card: it stays (lifted) in the hand while an
 * arrow points at where it will be played, like "Play" in the preview. A press without movement opens the preview.
 */
function HandCard({ instance, card, index, count, highlight, playable, onOpen, active, dimmed, onDragChange, onDragMove, hidden, onDrop }: HandCardProps) {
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
    // Fingers tremble more than a mouse
    const slack = e.pointerType === 'touch' ? 12 : 6;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) > slack) {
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
  // Fan: outer cards lean out and sink a little
  const offset = index - (count - 1) / 2;
  const lean = Math.min(3, 16 / count);
  const sink = offset * offset * Math.min(1.1, 7 / count);
  // The whole fan always fits in its row, and the cards only overlap as much as that needs
  const corners = 2 * Math.sin((((count - 1) / 2) * lean * Math.PI) / 180);
  const gap = count > 1 ? `min(-0.35rem, calc((100% - var(--hand-h) * ${(corners + (count * 5) / 7).toFixed(3)}) / ${2 * (count - 1)}))` : '0px';
  // Grown cards stay inside the screen: the first one grows to the right, the last one to the left
  const origin = count > 1 ? (index / (count - 1)) * 100 : 50;
  const read = { y: -14, scale: 1.55, rotate: 0, zIndex: 40 };
  return (
    <motion.div
      layout
      initial={{ y: 160, opacity: 0, rotate: 12 }}
      animate={
        hidden
          ? { y: sink, opacity: 0, scale: 0.6 }
          : active
            ? { y: -34, opacity: 1, scale: 1.1, rotate: 0, zIndex: 50 }
            : { y: highlight ? sink - 6 : sink, opacity: dimmed ? 0.45 : 1, scale: 1, rotate: offset * lean, zIndex: 0 }
      }
      whileHover={active || dimmed ? undefined : read}
      // On touch screens, holding a card down brings it close enough to read
      whileTap={active || dimmed ? undefined : read}
      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
      onPointerDown={press}
      style={{ marginLeft: index ? gap : 0, marginRight: index < count - 1 ? gap : 0, transformOrigin: `${origin}% 100%` }}
      className={`group/hand relative h-fit shrink-0 touch-none ${active ? 'cursor-grabbing' : 'cursor-grab'}`}
      data-hand-iid={instance.iid}
      data-playable={playable}
    >
      {/* Faded over a dark card of its own, so the neighbour behind does not show through */}
      <div className={`rounded-[4.6%/3.3%] ${playable || active ? '' : 'bg-[#0b0f1d]'}`}>
        <div className={`transition-opacity duration-200 ${playable || active ? '' : 'opacity-65 group-hover/hand:opacity-100 group-active/hand:opacity-100'}`}>
          <CardView card={card} size="hand" highlight={active ? 'playable' : highlight} preview={false} hover={false} />
        </div>
      </div>
    </motion.div>
  );
}

const SIDE_PANEL = 'rounded-xl bg-[linear-gradient(180deg,rgb(18_23_41/0.9),rgb(9_12_23/0.9))] shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.5),0_10px_20px_rgb(0_0_0/0.5)]';

function IconButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} aria-pressed={active} className={`grid h-10 w-10 place-items-center rounded-md transition hover:bg-white/10 hover:text-gold narrow:w-8 ${active ? 'text-gold' : 'text-mist'}`}>
      {children}
    </button>
  );
}

/** 2D / 3D table switch */
function ViewSwitch({ view, onToggle }: { view: '2d' | '3d'; onToggle: () => void }) {
  return (
    <button onClick={onToggle} title={t('Switch table view')} className="panel-inset mr-1 flex items-center rounded-lg p-1 text-[0.8rem] font-extrabold">
      {(['2d', '3d'] as const).map((v) => (
        <span key={v} className={`relative rounded-md px-3 py-1 transition-colors narrow:px-2 ${view === v ? 'text-[#2a1a05]' : 'text-mist'}`}>
          {view === v && <motion.span layoutId="view-pill" className="absolute inset-0 rounded-md bg-gradient-to-b from-[#fdeebd] to-[#c98f3a]" />}
          <span className="relative">{v.toUpperCase()}</span>
        </span>
      ))}
    </button>
  );
}

interface TurnControlsProps {
  game: GameView;
  mine: boolean;
  /** The game waits on you */
  awaited: boolean;
  /** Nothing can be sent right now */
  busy: boolean;
  /** Attacks you have declared */
  attacks: number;
  /** Nothing useful left to do: the button breathes */
  idle: boolean;
  onCombat: () => void;
  onPass: () => void;
  onEnd: () => void;
}

/** Clock and the big stone at the bottom right: attack, pass or end the turn, whatever comes next. */
function TurnControls({ game, mine, awaited, busy, attacks, idle, onCombat, onPass, onEnd }: TurnControlsProps) {
  const combat = game.phase === 'combat';
  const main = combat
    ? { label: t(game.resolving ? 'Resolving…' : awaited ? 'Pass' : 'Waiting…'), run: onPass, style: awaited ? 'btn-gold' : 'btn-ghost text-mist', on: awaited, id: 'pass' }
    : !mine
      ? { label: t('Enemy turn'), run: onEnd, style: 'btn-ghost text-mist', on: false, id: 'wait' }
      : attacks
        ? { label: `${t('Attack!')} (${attacks})`, run: onCombat, style: 'btn-danger', on: true, id: 'combat' }
        : { label: t('End turn'), run: onEnd, style: 'btn-gold', on: true, id: 'end' };
  const disabled = busy || !main.on || game.status !== 'playing';
  return (
    <div className="@container shrink-0 space-y-2">
      {game.status === 'playing' && <CountDown game={game} mine={awaited} />}
      <div className="relative">
        {main.on && (idle || main.id === 'combat') && <span className={`absolute inset-0 rounded-xl [animation:pulse-glow_1.4s_ease-in-out_infinite] ${main.id === 'combat' ? 'shadow-[0_0_30px_8px_rgb(255_93_85/0.8)]' : 'shadow-[0_0_30px_8px_rgb(255_205_95/0.8)]'}`} />}
        <motion.button type="button" data-action={main.id} disabled={disabled} onClick={main.run} whileTap={{ scale: 0.96 }} className={`btn relative w-full whitespace-nowrap rounded-xl py-4 font-display text-[length:clamp(0.75rem,8.2cqw,1.125rem)] font-black tracking-wide narrow:py-2.5 short:py-2 ${main.style} ${main.on && disabled ? 'saturate-50' : ''}`}>
          {main.label}
        </motion.button>
      </div>
    </div>
  );
}

const AUTO_PASS_MS = 1100;

/** Combat window: tells who can respond and lets you pass. Without anything to answer with, it passes by itself (setting). */
function ResponseBar({ game, awaited, attacker, canRespond, autoPass, pending, onPass }: { game: GameView; awaited: boolean; attacker: boolean; canRespond: boolean; autoPass: boolean; pending: boolean; onPass: () => void }) {
  const open = game.phase === 'combat' && !game.resolving && game.status === 'playing';
  const auto = open && awaited && autoPass && !canRespond && !pending;
  const pass = useRef(onPass);
  useEffect(() => {
    pass.current = onPass;
  });
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => pass.current(), AUTO_PASS_MS);
    return () => clearTimeout(timer);
  }, [auto, game.version]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          data-response-bar
          initial={{ opacity: 0, y: -30, x: '-50%' }}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={{ opacity: 0, y: -20, x: '-50%' }}
          transition={{ type: 'spring', stiffness: 340, damping: 28 }}
          // On phones it takes the place of the top bar: over the board it would hide the units it talks about
          className={`fixed left-1/2 top-[4.1rem] z-[47] flex max-w-[94vw] items-center gap-4 rounded-xl px-5 py-2.5 narrow:top-1 narrow:w-[calc(100vw-0.75rem)] narrow:max-w-none narrow:gap-3 narrow:px-3 narrow:py-1.5 short:top-0.5 short:gap-3 short:px-3 short:py-1 ${awaited ? 'bg-[linear-gradient(180deg,#2a2036,#120d1c)] shadow-[0_0_0_1px_#05070e,0_0_0_2.5px_#ecc877,0_0_34px_rgb(236_200_119/0.45)]' : 'bg-[#0d1120]/95 shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.6)]'}`}
        >
          {attacker ? <Swords className="h-6 w-6 shrink-0 text-[#ff8b7a]" aria-hidden /> : <Shield className="h-6 w-6 shrink-0 text-ally" aria-hidden />}
          <div className="min-w-0 leading-tight">
            <p className="font-display text-[1.02rem] font-extrabold text-parchment narrow:truncate narrow:text-[0.92rem] short:text-[0.92rem]">{awaited ? t(attacker ? 'Your priority' : 'You are under attack!') : t('{player} may respond…', { player: game.opponent.username })}</p>
            <p className="text-[0.84rem] text-mist narrow:text-[0.74rem] short:text-[0.74rem]">{!awaited ? t('Combat starts when both players pass.') : canRespond ? t('Cast a spell, use an ability or pass.') : t(auto ? 'You have nothing to respond with: passing…' : 'You have nothing to respond with.')}</p>
          </div>
          {awaited && (
            <Button size="md" onClick={onPass} disabled={pending} className="shrink-0 narrow:hidden short:hidden">
              {t('Pass')}
            </Button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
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
              {t(won ? 'Victory' : 'Defeat')}
            </motion.h2>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="flex flex-col items-center">
              <div className="rule-gold my-4 w-72" />
              <p className="text-lg text-parchment">{reason}</p>
              <p className="mt-3 flex items-center gap-2 text-2xl font-bold text-gold">
                <CoinIcon /> +{vsBot ? (won ? 50 : 10) : won ? 100 : 25} {t('coins')}
              </p>
              <Button size="lg" className="mt-7" onClick={onExit}>{t('Back to lobby')}</Button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
