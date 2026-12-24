import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, CardInstance, GameView, Square } from '../../shared/api/types';
import {
  abilityTargets,
  allSquares,
  attackPending,
  boardPieces,
  inAttackRange,
  isDeploySquare,
  key,
  moveRegion,
  outlineEdges,
  reachOf,
  unitOptions,
  type UnitActions,
  type UnitOrder,
} from '../../shared/game/board';
import { SQUARE_TIP_DELAY_MS } from './tooltips';
import type { FoeGrab, StrikeNow } from './useGame';

/** What both boards (2D and 3D) receive from the game page. */
export interface BoardProps {
  game: GameView;
  cards: Record<string, Card>;
  /** The game waits on you and no request is in flight */
  myAction: boolean;
  /** A card from your hand is being placed: squares it can go to */
  aim?: Aim | null;
  onMove: (unit: CardInstance, to: Square) => void;
  onAttack: (unit: CardInstance, target: Square) => void;
  onAbility: (unit: CardInstance, target: Square) => void;
  onInspect: (unit: CardInstance, mine: boolean) => void;
  /** Move, attack or ability picked from the card preview: pick a square, click elsewhere to cancel */
  order?: UnitOrder | null;
  onOrderEnd?: () => void;
  /** Attack being played right now */
  strike?: StrikeNow | null;
  /** You picked up / aimed / released one of your units (sent live to the opponent) */
  onGrab?: (iid: string | null, over?: Square | null) => void;
  /** The opponent is holding one of their units */
  foeGrab?: FoeGrab | null;
  /** What each of your units can still do this turn */
  unitActions?: Record<string, UnitActions>;
  /** Dice are rolling or a blow is landing: no tooltips in the way */
  busy?: boolean;
}

export interface Aim {
  card: Card;
  keys: Set<string>;
  hostile: boolean;
  over: string | null;
}

export interface Drag {
  iid: string;
  x0: number;
  y0: number;
  px: number;
  py: number;
  moved: boolean;
  /** How far the pointer has to go to be a drag and not a press: fingers tremble more than a mouse */
  slack: number;
  touch: boolean;
  /** Legal square under the pointer */
  over: string | null;
  /** Set when it comes from a preview order: follows the pointer without a held button */
  order?: UnitOrder['kind'];
}

/** How a square is lit */
export type Glow = 'ally' | 'ally-over' | 'foe' | 'foe-over' | 'range' | 'held' | null;
export type ArrowTone = 'attack' | 'move' | 'idle' | 'held';
export interface BoardArrow {
  id: string;
  /** Unit it leaves from */
  iid: string;
  from: Square;
  to: Square | 'pointer';
  tone: ArrowTone;
}

const DRAG_THRESHOLD = 6;
const TOUCH_THRESHOLD = 12;
const NONE: ReadonlySet<string> = new Set();
export const squareOf = (k: string): Square => {
  const [x, y] = k.split(',').map(Number);
  return { x, y };
};

/**
 * Everything a player does on a board, whatever it is drawn with: dragging units, orders from the preview, hovering,
 * and which squares and arrows that lights up. `pick` turns a screen point into the square under it.
 */
export function useBoardInput(props: BoardProps, pick: (px: number, py: number) => string | null) {
  const { game, cards, aim, onMove, onAttack, onAbility, onInspect, order, onOrderEnd, strike, onGrab, foeGrab } = props;
  const me = game.you;
  const foe = game.opponent;
  const myUnits = me.battlefield.filter((c) => c.pos);
  const foeUnits = foe.battlefield.filter((c) => c.pos);
  const squares = useMemo(() => allSquares(game.size), [game.size]);

  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  // Square tooltip: shown after the pointer rests on an empty square for a moment
  const [cellTip, setCellTip] = useState<string | null>(null);
  const cellTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enterCell = (k: string) => {
    clearTimeout(cellTimer.current);
    setCellTip(null);
    cellTimer.current = setTimeout(() => setCellTip(k), SQUARE_TIP_DELAY_MS);
  };
  const leaveCell = (k: string) => {
    clearTimeout(cellTimer.current);
    setCellTip((cur) => (cur === k ? null : cur));
  };
  useEffect(() => () => clearTimeout(cellTimer.current), []);

  const dragUnit = drag ? myUnits.find((u) => u.iid === drag.iid) : undefined;
  const kind = drag?.order;
  const { reach, targets, help } = useMemo(() => {
    const empty = { reach: new Map<string, number>(), targets: new Set<string>(), help: new Set<string>() };
    if (!dragUnit) return empty;
    if (kind === 'ability') {
      const at = new Set(abilityTargets(game, cards, dragUnit));
      return cards[dragUnit.code].unit?.ability?.kind === 'mend' ? { ...empty, help: at } : { ...empty, targets: at };
    }
    const can = unitOptions(game, cards, dragUnit);
    return { ...empty, reach: kind === 'attack' ? empty.reach : can.reach, targets: kind === 'move' ? empty.targets : can.targets };
  }, [dragUnit, kind, game, cards]);
  const legal = (k: string | null) => (k && (reach.has(k) || targets.has(k) || help.has(k)) ? k : null);

  /** Squares a unit attacks from `from`, or none when it has already used (or declared) its attack. */
  const attackArea = (unit: CardInstance, from: Square) => {
    if (!attackPending(game, unit)) return NONE;
    const range = reachOf(cards[unit.code], unit);
    return new Set(squares.filter((s) => inAttackRange(from, s, range)).map(key));
  };
  // While moving a unit, its attack range from the square it would land on shows in faint red
  const dragRange = useMemo(() => {
    if (!dragUnit || !drag?.moved || kind === 'attack' || kind === 'ability') return NONE;
    return attackArea(dragUnit, drag.over && reach.has(drag.over) ? squareOf(drag.over) : dragUnit.pos!);
  }, [dragUnit, drag?.moved, drag?.over, kind, reach]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hovering a unit previews its attack range, and its movement range as an outline
  const hoverUnit = !drag && !aim && hover ? [...myUnits, ...foeUnits].find((u) => u.iid === hover) : undefined;
  const hoverRange = useMemo(() => (hoverUnit ? attackArea(hoverUnit, hoverUnit.pos!) : NONE), [hoverUnit, game]); // eslint-disable-line react-hooks/exhaustive-deps
  const hoverMove = useMemo(() => (hoverUnit ? outlineEdges(moveRegion(game, cards, hoverUnit)) : null), [hoverUnit, game, cards]);

  // An order from the card preview turns into a "virtual drag" that follows the pointer.
  useEffect(() => {
    if (order) {
      setHover(null);
      setDrag({ iid: order.iid, x0: 0, y0: 0, px: 0, py: 0, moved: true, slack: 0, touch: false, over: null, order: order.kind });
    } else setDrag((d) => (d?.order ? null : d));
  }, [order?.iid, order?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!drag) return;
    const release = (e: PointerEvent) => {
      const unit = myUnits.find((u) => u.iid === drag.iid);
      const over = legal(pick(e.clientX, e.clientY));
      if (!unit || !over) return;
      if (kind === 'ability') onAbility(unit, squareOf(over));
      else if (targets.has(over)) onAttack(unit, squareOf(over));
      else onMove(unit, squareOf(over));
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!e.isPrimary) return; // a second finger on the screen
      setDrag((d) => d && { ...d, px: e.clientX, py: e.clientY, moved: d.moved || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > d.slack, over: legal(pick(e.clientX, e.clientY)) });
    };
    const cancel = () => {
      setDrag(null);
      onOrderEnd?.();
    };
    // Order mode: one click picks the square, or cancels when it is not legal
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      cancel();
      if (e.button === 0) release(e); // right click cancels, like Esc
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cancel();
    const onUp = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      setDrag(null);
      const unit = myUnits.find((u) => u.iid === drag.iid);
      if (!unit) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) <= drag.slack) return onInspect(unit, true);
      release(e);
    };
    window.addEventListener('pointermove', onPointerMove);
    if (!drag.order) {
      window.addEventListener('pointerup', onUp);
      // The system took the gesture (a call, a notification…): the unit goes back to its square
      window.addEventListener('pointercancel', cancel);
      return () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', cancel);
      };
    }
    window.addEventListener('keydown', onKey);
    // Armed on the next tick so the click on the preview button does not count
    const armed = setTimeout(() => window.addEventListener('pointerdown', onDown, true));
    return () => {
      clearTimeout(armed);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [drag?.iid, drag?.order, drag?.moved, reach, targets, help]); // eslint-disable-line react-hooks/exhaustive-deps

  const startDrag = (unit: CardInstance, e: PointerEvent) => {
    if (!e.isPrimary) return;
    const { clientX: x, clientY: y } = e;
    const touch = e.pointerType === 'touch';
    setHover(null);
    setDrag({ iid: unit.iid, x0: x, y0: y, px: x, py: y, moved: false, slack: touch ? TOUCH_THRESHOLD : DRAG_THRESHOLD, touch, over: null });
  };

  // Tell the opponent what you are holding (live hint)
  const grabSent = useRef(false);
  useEffect(() => {
    if (drag?.moved) {
      grabSent.current = true;
      onGrab?.(drag.iid, drag.over ? squareOf(drag.over) : null);
    } else if (!drag && grabSent.current) {
      grabSent.current = false;
      onGrab?.(null);
    }
  }, [drag?.iid, drag?.moved, drag?.over]); // eslint-disable-line react-hooks/exhaustive-deps

  const held = foeGrab ? foeUnits.find((u) => u.iid === foeGrab.iid) : undefined;

  const arrows: BoardArrow[] = [];
  if (drag?.moved && dragUnit) {
    const tone: ArrowTone = !drag.over ? 'idle' : targets.has(drag.over) ? 'attack' : 'move';
    arrows.push({ id: 'drag', iid: drag.iid, from: dragUnit.pos!, to: drag.over ? squareOf(drag.over) : 'pointer', tone });
  }
  if (held && foeGrab?.over) arrows.push({ id: 'held', iid: held.iid, from: held.pos!, to: foeGrab.over, tone: 'held' });
  // Declared attacks stay drawn until each one is played: its own arrow goes away just before the blow (spec 010)
  for (const a of game.attacks) {
    const unit = [...myUnits, ...foeUnits].find((u) => u.iid === a.iid);
    if (unit && a.iid !== strike?.iid) arrows.push({ id: `attack-${a.iid}`, iid: a.iid, from: unit.pos!, to: a.target, tone: 'attack' });
  }

  const occupied = new Set(boardPieces(game).map((p) => key(p.pos)));
  const glowOf = (k: string): Glow => {
    if (aim?.keys.has(k)) return `${aim.hostile ? 'foe' : 'ally'}${aim.over === k ? '-over' : ''}`;
    if (drag?.moved) {
      if (targets.has(k)) return drag.over === k ? 'foe-over' : 'foe';
      if (reach.has(k) || help.has(k)) return drag.over === k ? 'ally-over' : 'ally';
      if (dragRange.has(k)) return 'range';
    }
    if (held && foeGrab?.over && key(foeGrab.over) === k) return 'held';
    return hoverRange.has(k) ? 'range' : null;
  };
  /** Pieces standing inside the attack range shown: they get a red frame on top */
  const framed = [...(drag?.moved ? dragRange : hoverRange)].filter((k) => occupied.has(k) && k !== (drag ? dragUnit?.pos && key(dragUnit.pos) : hoverUnit && key(hoverUnit.pos!)));

  const zoneOf = (s: Square): 'mine' | 'foe' | null => (isDeploySquare(me.homeRow, s, game.size) ? 'mine' : isDeploySquare(foe.homeRow, s, game.size) ? 'foe' : null);

  return {
    myUnits,
    foeUnits,
    squares,
    drag,
    dragUnit,
    /** The square under the pointer would be attacked (or hindered) */
    hostile: !!drag?.over && targets.has(drag.over),
    startDrag,
    hover,
    setHover,
    hoverUnit: props.busy ? undefined : hoverUnit,
    hoverMove: hoverUnit ? hoverMove : null,
    cellTip: drag || aim || hoverUnit || props.busy ? null : cellTip,
    enterCell,
    leaveCell,
    held,
    arrows,
    glowOf,
    framed,
    zoneOf,
  };
}
export type BoardInput = ReturnType<typeof useBoardInput>;

/** How a unit of the board is shown and what it answers to. */
export function unitLook(props: BoardProps, unit: CardInstance, mine: boolean) {
  const { game, myAction, unitActions } = props;
  const acts = unitActions?.[unit.iid];
  const awaited = mine && game.awaitingPlayerId === game.you.id && game.status === 'playing';
  return {
    canDrag: mine && myAction && !!acts?.drag,
    ready: awaited && !!acts?.any,
    /** Squares it can still move, shown on your units while you may move them */
    moves: awaited && game.phase !== 'combat' && acts?.any ? unit.movesLeft : 0,
    spent: awaited && game.phase !== 'combat' && !acts?.any,
    declared: game.attacks.some((a) => a.iid === unit.iid),
  };
}
