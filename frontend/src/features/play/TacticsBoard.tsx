import { AnimatePresence, motion, useAnimate, useIsPresent } from 'motion/react';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Card, CardInstance, DiceRoll, GameView, Square, Terrain, TerrainPerk } from '../../shared/api/types';
import { ABILITY_LABEL, attackLabel, attackRange, FEET_PER_SQUARE, formatDice, inAttackRange, isDeploySquare, key, moveRegion, outlineEdges, PERK_LABEL, perkOf, reachBadge, reachOf, reachText, reachable, SIZE, TERRAIN_COST, TERRAIN_META, terrainAt, type BoardPiece, type UnitActions, type UnitOrder } from '../../shared/game/board';
import { ImpactBurst, shake, useHit } from '../../shared/ui/fx';
import { COLOR_META } from '../../shared/ui/theme';
import type { FoeGrab } from './useGame';
import { ArrowsLayer, type ArrowSpec } from './ArrowsLayer';

interface Props {
  game: GameView;
  cards: Record<string, Card>;
  /** It is your turn and no request is in flight */
  myAction: boolean;
  /** A creature from your hand is being dragged: highlight deploy squares */
  deployHint: boolean;
  /** Snapped preview of the creature being dragged from your hand */
  deployPreview?: { card: Card; key: string } | null;
  onMove: (unit: CardInstance, to: Square) => void;
  onAttack: (unit: CardInstance, target: Square) => void;
  onInspect: (unit: CardInstance, mine: boolean) => void;
  /** Move/attack picked from the card preview: pick a square with the arrow, click elsewhere to cancel */
  order?: UnitOrder | null;
  onOrderEnd?: () => void;
  /** Opponent attack being rolled right now */
  foeArrow?: FoeArrow | null;
  /** You picked up / aimed / released one of your units (sent live to the opponent) */
  onGrab?: (iid: string | null, over?: Square | null) => void;
  /** The opponent is holding one of their units */
  foeGrab?: FoeGrab | null;
  /** What each of your units can still do this turn */
  unitActions?: Record<string, UnitActions>;
  /** A spell from your hand is being aimed: valid target squares and the one under the pointer */
  spellAim?: SpellAim | null;
}

export type SpellAim = { keys: Set<string>; hostile: boolean; over: string | null };

export type FoeArrow = { iid: string; target: Square; seq: number };
export type { FoeGrab } from './useGame';

interface Drag {
  iid: string;
  x0: number;
  y0: number;
  px: number;
  py: number;
  moved: boolean;
  /** Snapped destination (nearest reachable square or target) */
  over: string | null;
  overRect: DOMRect | null;
  cell: number;
  /** Set when the drag comes from a preview order: follows the pointer without a held button */
  order?: UnitOrder['kind'];
}

const DRAG_THRESHOLD = 6;

/** Latest dice roll, readable by tokens that are already unmounting (their props are frozen). */
const RollContext = createContext<RefObject<DiceRoll | null> | null>(null);

export interface SnappedCell {
  key: string;
  /** Screen rect of the square (2D board only) */
  rect: DOMRect | null;
}

/** The 3D board registers a picker so hand-card drags can snap onto its squares too. */
export const boardPicker: { current: ((px: number, py: number, valid: Iterable<string>, maxCells?: number) => string | null) | null } = { current: null };

/**
 * Valid square closest to the pointer while it is over the board (with a small margin),
 * so drag previews snap to the nearest legal destination.
 */
/** Every square of the board, as keys */
export const ALL_SQUARES: string[] = Array.from({ length: SIZE * SIZE }, (_, i) => `${i % SIZE},${Math.floor(i / SIZE)}`);

/**
 * The square under the pointer, only if it is one of `valid` (no snapping to another square).
 * Used by every drag/aim so the arrow points at the square under the cursor, or at nothing.
 */
export function cellUnderPointer(px: number, py: number, valid: Iterable<string>): SnappedCell | null {
  const set = valid instanceof Set ? (valid as Set<string>) : new Set(valid);
  const hit = nearestCell(px, py, ALL_SQUARES, 0.75);
  return hit && set.has(hit.key) ? hit : null;
}

export function nearestCell(px: number, py: number, valid: Iterable<string>, maxCells?: number): SnappedCell | null {
  if (boardPicker.current) {
    const k = boardPicker.current(px, py, valid, maxCells);
    return k ? { key: k, rect: null } : null;
  }
  const board = document.querySelector('[data-board]')?.getBoundingClientRect();
  if (!board) return null;
  const margin = (board.width / SIZE) * 0.6;
  if (px < board.left - margin || px > board.right + margin || py < board.top - margin || py > board.bottom + margin) return null;
  let best: (SnappedCell & { d: number }) | null = null;
  for (const k of valid) {
    const rect = document.querySelector(`[data-board-cell="${k}"]`)?.getBoundingClientRect();
    if (!rect) continue;
    const d = Math.hypot(rect.left + rect.width / 2 - px, rect.top + rect.height / 2 - py);
    if (!best || d < best.d) best = { key: k, rect, d };
  }
  if (best && maxCells !== undefined && best.d > maxCells * (board.width / SIZE)) return null;
  return best && { key: best.key, rect: best.rect };
}

/** Fake instance used to draw a preview token for a card that is not on the board yet. */
const previewInstance = (card: Card): CardInstance => ({
  iid: 'preview',
  code: card.code,
  tapped: false,
  summoningSick: false,
  pos: null,
  hp: card.unit?.hp ?? 1,
  movesLeft: 0,
  attacked: false,
  abilityUsed: false,
  bonusDice: [],
});

/**
 * 9×9 tactics board (spec 007). Your side is always drawn at the bottom (the view is rotated 180° for the player on row 0).
 * Tokens live in an absolutely positioned layer and move with transforms, so movement animates smoothly.
 */
export function TacticsBoard({ game, cards, myAction, deployHint, deployPreview, onMove, onAttack, onInspect, order, onOrderEnd, foeArrow, onGrab, foeGrab, unitActions, spellAim }: Props) {
  const me = game.you;
  const foe = game.opponent;
  const flip = me.homeRow === 0;
  const toView = (s: Square) => ({ col: flip ? SIZE - 1 - s.x : s.x, row: flip ? SIZE - 1 - s.y : s.y });
  const toSquare = (col: number, row: number): Square => ({ x: flip ? SIZE - 1 - col : col, y: flip ? SIZE - 1 - row : row });

  const myUnits = me.battlefield.filter((c) => c.pos);
  const foeUnits = foe.battlefield.filter((c) => c.pos);
  const pieces: BoardPiece[] = useMemo(
    () => [
      { pos: me.nexus, owner: me.id, nexus: true },
      { pos: foe.nexus, owner: foe.id, nexus: true },
      ...myUnits.map((u) => ({ pos: u.pos!, owner: me.id })),
      ...foeUnits.map((u) => ({ pos: u.pos!, owner: foe.id })),
    ],
    [game.version], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  // Square tooltip: shown after the pointer rests on an empty square for a moment
  const [cellTip, setCellTip] = useState<string | null>(null);
  const cellTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enterCell = (k: string) => {
    if (cellTimer.current) clearTimeout(cellTimer.current);
    setCellTip(null);
    cellTimer.current = setTimeout(() => setCellTip(k), SQUARE_TIP_DELAY_MS);
  };
  const leaveCell = (k: string) => {
    if (cellTimer.current) clearTimeout(cellTimer.current);
    setCellTip((t) => (t === k ? null : t));
  };
  useEffect(() => () => void (cellTimer.current && clearTimeout(cellTimer.current)), []);
  const boardRef = useRef<HTMLDivElement>(null);
  const dragUnit = drag ? myUnits.find((u) => u.iid === drag.iid) : undefined;

  const reach = useMemo(
    () =>
      dragUnit && !dragUnit.summoningSick && drag?.order !== 'attack'
        ? reachable(dragUnit.pos!, me.id, dragUnit.movesLeft, pieces, game.terrain, cards[dragUnit.code].unit?.terrain?.type)
        : new Map<string, number>(),
    [dragUnit, pieces, me.id, drag?.order, game.terrain, cards],
  );
  const targets = useMemo(() => {
    if (!dragUnit || dragUnit.attacked || dragUnit.summoningSick || drag?.order === 'move') return new Set<string>();
    const range = reachOf(game, cards[dragUnit.code], dragUnit);
    return new Set([foe.nexus, ...foeUnits.map((u) => u.pos!)].filter((s) => inAttackRange(dragUnit.pos!, s, range)).map(key));
  }, [dragUnit, cards, foe.nexus, foeUnits, drag?.order]);

  // While moving a unit, its attack range from the square it would land on (or from where it stands) shows in
  // faint red, even if it already attacked this turn, to plan the next attack.
  const dragRange = useMemo(() => {
    const out = new Set<string>();
    if (!dragUnit || !drag?.moved || drag.order === 'attack' || !dragUnit.pos) return out;
    const from = drag.over && reach.has(drag.over) ? (([x, y]) => ({ x, y }))(drag.over.split(',').map(Number)) : dragUnit.pos;
    const range = reachOf(game, cards[dragUnit.code], { ...dragUnit, pos: from });
    for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) if (inAttackRange(from, { x, y }, range)) out.add(key({ x, y }));
    return out;
  }, [dragUnit, drag?.moved, drag?.order, drag?.over, reach, game, cards]);

  // Hovering one of your units previews its attack range.
  const hoverUnit = !drag && hover ? [...myUnits, ...foeUnits].find((u) => u.iid === hover) : undefined;
  const hoverRange = useMemo(() => {
    if (!hoverUnit) return new Set<string>();
    const range = reachOf(game, cards[hoverUnit.code], hoverUnit);
    const out = new Set<string>();
    for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) if (inAttackRange(hoverUnit.pos!, { x, y }, range)) out.add(key({ x, y }));
    return out;
  }, [hoverUnit, cards]);
  // ...and its movement range as a dashed grey outline (yours or the enemy's)
  const hoverMove = useMemo(() => (hoverUnit ? outlineEdges(moveRegion(game, cards, hoverUnit)) : null), [hoverUnit, cards, game]);

  // An order from the card preview turns into a "virtual drag" that follows the pointer.
  useEffect(() => {
    if (order) {
      const cell = (boardRef.current?.getBoundingClientRect().width ?? 450) / SIZE;
      setHover(null);
      setDrag({ iid: order.iid, x0: 0, y0: 0, px: 0, py: 0, moved: true, over: null, overRect: null, cell, order: order.kind });
    } else setDrag((d) => (d?.order ? null : d));
  }, [order?.iid, order?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!drag) return;
    const valid = [...reach.keys(), ...targets];
    // Only the square under the pointer counts (its own square or an illegal one means "no target").
    const validSet = new Set(valid);
    const pick = (x: number, y: number) => cellUnderPointer(x, y, validSet);
    const onMoveEvt = (e: PointerEvent) => {
      const snap = pick(e.clientX, e.clientY);
      setDrag(
        (d) =>
          d && {
            ...d,
            px: e.clientX,
            py: e.clientY,
            moved: d.moved || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > DRAG_THRESHOLD,
            over: snap?.key ?? null,
            overRect: snap?.rect ?? null,
          },
      );
    };
    const onDown = (e: PointerEvent) => {
      // Order mode: one click picks the square (or cancels when it is not valid)
      e.preventDefault();
      e.stopPropagation();
      const unit = myUnits.find((u) => u.iid === drag.iid);
      setDrag(null);
      onOrderEnd?.();
      if (e.button !== 0) return; // right click cancels, like Esc
      const over = pick(e.clientX, e.clientY)?.key;
      if (!unit || !over) return;
      const [x, y] = over.split(',').map(Number);
      if (targets.has(over)) onAttack(unit, { x, y });
      else if (reach.has(over)) onMove(unit, { x, y });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setDrag(null);
      onOrderEnd?.();
    };
    if (drag.order) {
      window.addEventListener('pointermove', onMoveEvt);
      window.addEventListener('keydown', onKey);
      // Armed on the next tick so the click on the preview button does not count
      const t = setTimeout(() => window.addEventListener('pointerdown', onDown, true));
      return () => {
        clearTimeout(t);
        window.removeEventListener('pointermove', onMoveEvt);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', onDown, true);
      };
    }
    const onUp = (e: PointerEvent) => {
      const d = drag;
      setDrag(null);
      const unit = myUnits.find((u) => u.iid === d.iid);
      if (!unit) return;
      const moved = d.moved || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > DRAG_THRESHOLD;
      if (!moved) return onInspect(unit, true);
      const over = pick(e.clientX, e.clientY)?.key;
      if (!over) return;
      const [x, y] = over.split(',').map(Number);
      if (targets.has(over)) onAttack(unit, { x, y });
      else if (reach.has(over)) onMove(unit, { x, y });
    };
    window.addEventListener('pointermove', onMoveEvt);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMoveEvt);
      window.removeEventListener('pointerup', onUp);
    };
  }, [drag?.iid, drag?.order, reach, targets]); // eslint-disable-line react-hooks/exhaustive-deps

  const startDrag = (unit: CardInstance) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const cell = (boardRef.current?.getBoundingClientRect().width ?? 450) / SIZE;
    setHover(null);
    setDrag({ iid: unit.iid, x0: e.clientX, y0: e.clientY, px: e.clientX, py: e.clientY, moved: false, over: null, overRect: null, cell });
  };

  // Tell the opponent what you are holding (live hint)
  const grabSent = useRef(false);
  useEffect(() => {
    if (drag?.moved) {
      grabSent.current = true;
      const over = drag.over ? drag.over.split(',').map(Number) : null;
      onGrab?.(drag.iid, over ? { x: over[0], y: over[1] } : null);
    } else if (!drag && grabSent.current) {
      grabSent.current = false;
      onGrab?.(null);
    }
  }, [drag?.iid, drag?.moved, drag?.over]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lunge for the unit that just attacked
  const roll = game.lastRoll;
  const lunge = (u: CardInstance) => {
    if (!roll || roll.kind !== 'attack' || roll.iid !== u.iid || !roll.target || !u.pos) return undefined;
    const a = toView(u.pos);
    const b = toView(roll.target);
    return { seq: roll.seq, dx: Math.sign(b.col - a.col), dy: Math.sign(b.row - a.row) };
  };

  const arrows: ArrowSpec[] = [];
  if (drag?.moved) {
    const color = drag.over && targets.has(drag.over) ? '#ef4444' : drag.over && reach.has(drag.over) ? '#34d399' : '#a3a3a3';
    arrows.push({ from: `[data-unit="${drag.iid}"]`, to: drag.over ? `[data-board-cell="${drag.over}"]` : 'pointer', color });
  }

  const foeHeld = foeGrab ? foeUnits.find((u) => u.iid === foeGrab.iid) : undefined;
  if (foeHeld && foeGrab?.over) arrows.push({ from: `[data-unit="${foeHeld.iid}"]`, to: `[data-board-cell="${key(foeGrab.over)}"]`, color: '#fb923c' });
  const foeAttacker = foeArrow ? foeUnits.find((u) => u.iid === foeArrow.iid) : undefined;
  if (foeAttacker) arrows.push({ from: `[data-unit="${foeAttacker.iid}"]`, to: `[data-board-cell="${key(foeArrow!.target)}"]`, color: '#f43f5e' });

  /** Highlight drawn over the terrain tile (empty string = just the terrain) */
  const cellClass = (s: Square) => {
    const k = key(s);
    if (spellAim?.keys.has(k)) {
      const over = spellAim.over === k;
      return spellAim.hostile
        ? over ? 'bg-red-500/45 ring-2 ring-inset ring-red-400' : 'bg-red-500/20 ring-1 ring-inset ring-red-500/60'
        : over ? 'bg-emerald-400/45 ring-2 ring-inset ring-emerald-300' : 'bg-emerald-500/20 ring-1 ring-inset ring-emerald-500/50';
    }
    if (drag?.moved) {
      if (targets.has(k)) return drag.over === k ? 'bg-red-500/45 ring-2 ring-inset ring-red-400' : 'bg-red-500/25 ring-1 ring-inset ring-red-500/60';
      if (reach.has(k)) return drag.over === k ? 'bg-emerald-400/45 ring-2 ring-inset ring-emerald-300' : `bg-emerald-500/20${dragRange.has(k) ? ' ring-1 ring-inset ring-red-500/50' : ''}`;
      if (dragRange.has(k)) return 'bg-red-500/15 ring-1 ring-inset ring-red-500/35';
    }
    if (deployHint && isDeploySquare(me.homeRow, s) && !pieces.some((p) => key(p.pos) === k))
      return deployPreview?.key === k ? 'bg-emerald-400/40 ring-2 ring-inset ring-emerald-300' : 'bg-emerald-500/20 ring-1 ring-inset ring-emerald-500/40';
    if (foeHeld && foeGrab?.over && key(foeGrab.over) === k) return 'bg-orange-500/25 ring-2 ring-inset ring-orange-400/80';
    if (foeAttacker && key(foeArrow!.target) === k) return 'bg-rose-500/35 ring-2 ring-inset ring-rose-400';
    if (!spellAim && hoverRange.has(k)) return 'bg-red-500/30 ring-1 ring-inset ring-red-500/40';
    return '';
  };

  const rollRef = useRef<DiceRoll | null>(null);
  rollRef.current = game.lastRoll;

  return (
    <RollContext.Provider value={rollRef}>
    <div ref={boardRef} data-board className="relative aspect-square h-full max-h-full max-w-full select-none rounded-lg border border-neutral-700/70 bg-neutral-950 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)]">
      {/* Cells */}
      <div className="absolute inset-0 grid grid-cols-9 grid-rows-9 overflow-hidden rounded-lg">
        {Array.from({ length: SIZE * SIZE }, (_, i) => {
          const col = i % SIZE;
          const row = Math.floor(i / SIZE);
          const s = toSquare(col, row);
          const mineSide = isDeploySquare(me.homeRow, s);
          const foeSide = isDeploySquare(foe.homeRow, s);
          const t = terrainAt(game.terrain, s);
          const meta = TERRAIN_META[t];
          return (
            <div
              key={i}
              data-cell={key(s)}
              data-board-cell={key(s)}
              data-terrain={t}
              onPointerEnter={() => enterCell(key(s))}
              onPointerLeave={() => leaveCell(key(s))}
              className={`relative ${meta.tile[(col + row) % 2 === 0 ? 1 : 0]} ${mineSide ? 'shadow-[inset_0_0_0_1px_rgb(16_185_129/0.08)]' : foeSide ? 'shadow-[inset_0_0_0_1px_rgb(239_68_68/0.08)]' : ''}`}
            >
              {t !== 'plains' && (
                <>
                  <span className="pointer-events-none absolute inset-0 grid place-items-center text-[clamp(1rem,4vh,2.4rem)] opacity-20 grayscale-[30%]">{meta.icon}</span>
                  <span className="pointer-events-none absolute bottom-[3%] right-[5%] text-[clamp(7px,1.2vh,11px)] opacity-70">{meta.icon}</span>
                </>
              )}
              <div className={`absolute inset-0 transition-colors duration-150 ${cellClass(s)}`} />
              {(() => {
                const e = !drag && !spellAim ? hoverMove?.get(key(s)) : undefined;
                if (!e) return null;
                const [top, bottom, left, right] = flip ? [e.s, e.n, e.e, e.w] : [e.n, e.s, e.w, e.e];
                return (
                  <div
                    data-move-outline
                    className="pointer-events-none absolute inset-0 border-dashed border-neutral-300/80"
                    style={{ borderTopWidth: top ? 2 : 0, borderBottomWidth: bottom ? 2 : 0, borderLeftWidth: left ? 2 : 0, borderRightWidth: right ? 2 : 0 }}
                  />
                );
              })()}
            </div>
          );
        })}
      </div>
      {/* Pieces */}
      <div className="pointer-events-none absolute inset-0">
        <NexusPiece hp={me.life} mine view={toView(me.nexus)} sq={me.nexus} destroyed={game.status === 'finished' && me.life <= 0} />
        <NexusPiece hp={foe.life} mine={false} view={toView(foe.nexus)} sq={foe.nexus} destroyed={game.status === 'finished' && foe.life <= 0} />
        <AnimatePresence>
          {[...myUnits.map((u) => [u, true] as const), ...foeUnits.map((u) => [u, false] as const)].map(([u, mine]) => {
            const v = toView(u.pos!);
            const def = cards[u.code];
            // Bright border while it still has something to do; dull (spent) once it has nothing left this turn
            const myTurnNow = game.awaitingPlayerId === me.id && game.status === 'playing';
            const acts = unitActions?.[u.iid];
            const canAct = mine && myAction && !!acts?.drag;
            const ready = mine && myTurnNow && !!acts?.any;
            const spent = mine && myTurnNow && !acts?.any;
            return (
              <motion.div
                key={u.iid}
                data-cell={key(u.pos!)}
                data-unit={u.iid}
                className={`pointer-events-auto absolute left-0 top-0 z-10 ${canAct ? 'cursor-grab' : 'cursor-pointer'}`}
                style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%` }}
                initial={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: 0.2, opacity: 0 }}
                animate={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: foeHeld?.iid === u.iid ? 1.15 : 1, opacity: drag?.iid === u.iid && drag.moved ? 0.45 : 1 }}
                exit={{ opacity: [1, 1, 0], transition: { duration: 1.3, times: [0, 0.85, 1] } }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                onPointerEnter={() => setHover(u.iid)}
                onPointerLeave={() => setHover((h) => (h === u.iid ? null : h))}
                onPointerDown={canAct ? startDrag(u) : undefined}
                onClick={canAct ? undefined : () => onInspect(u, mine)}
              >
                <div className={`absolute inset-[5%] ${foeHeld?.iid === u.iid ? 'rounded-lg shadow-[0_10px_18px_rgb(0_0_0/0.7),0_0_0_2px_rgb(251_146_60/0.9)]' : ''}`}>
                  <Token unit={u} card={def} mine={mine} ready={ready} spent={spent} lunge={lunge(u)} perk={perkOf(game, def, u)} />
                </div>
                {foeHeld?.iid === u.iid && (
                  <span className="pointer-events-none absolute -top-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded bg-orange-500 px-1 text-[9px] font-bold uppercase text-black">
                    ✋ held
                  </span>
                )}
                {hover === u.iid && !drag && <UnitTooltip unit={u} card={def} mine={mine} below={v.row < 2} perk={perkOf(game, def, u)} />}
              </motion.div>
            );
          })}
        </AnimatePresence>
        {cellTip && !drag && !spellAim && !deployHint && (() => {
          const [x, y] = cellTip.split(',').map(Number);
          const v = toView({ x, y });
          return (
            <div
              className="pointer-events-none absolute left-0 top-0 z-40"
              style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%`, transform: `translate(${v.col * 100}%, ${v.row * 100}%)` }}
            >
              <SquareTooltip
                terrain={terrainAt(game.terrain, { x, y })}
                zone={isDeploySquare(me.homeRow, { x, y }) ? 'mine' : isDeploySquare(foe.homeRow, { x, y }) ? 'foe' : null}
                cards={cards}
                position={`absolute left-1/2 -translate-x-1/2 ${v.row < 3 ? 'top-full mt-1' : 'bottom-full mb-1'}`}
              />
            </div>
          );
        })()}
        {/* Attack range over occupied squares (hover, or while moving a unit): a red frame on top of the pieces */}
        {(() => {
          const range = drag?.moved ? dragRange : spellAim ? null : hoverRange;
          if (!range?.size) return null;
          const src = drag?.moved ? drag.iid : hoverUnit?.iid;
          const occupied = [foe.nexus, me.nexus, ...[...myUnits, ...foeUnits].filter((u) => u.iid !== src).map((u) => u.pos!)].filter((sq) => range.has(key(sq)));
          return occupied.map((sq) => {
            const v = toView(sq);
            return (
              <div
                key={`rng-${key(sq)}`}
                data-range-frame
                className="pointer-events-none absolute left-0 top-0 z-20 rounded-md ring-2 ring-inset ring-red-500/80"
                style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%`, transform: `translate(${v.col * 100}%, ${v.row * 100}%)` }}
              />
            );
          });
        })()}
        {deployPreview && <DeployPreview card={deployPreview.card} view={(() => { const [x, y] = deployPreview.key.split(',').map(Number); return toView({ x, y }); })()} />}
      </div>

      {/* Overlays are portaled to <body>: the board sits inside a transformed (2D/3D) container, which would offset fixed elements. */}
      {createPortal(
        <>
          {/* Drag ghost: follows the pointer, snaps onto the nearest valid square */}
          {drag?.moved && dragUnit && (
            <motion.div
              className="pointer-events-none fixed left-0 top-0 z-50"
              style={{ width: drag.cell * 0.9, height: drag.cell * 0.9 }}
              initial={false}
              animate={
                drag.overRect
                  ? { x: drag.overRect.left + drag.overRect.width / 2 - drag.cell * 0.45, y: drag.overRect.top + drag.overRect.height / 2 - drag.cell * 0.45, scale: 1, opacity: 0.95 }
                  : { x: drag.px - drag.cell * 0.45, y: drag.py - drag.cell * 0.45, scale: 1.08, opacity: 0.8 }
              }
              transition={drag.overRect ? { type: 'spring', stiffness: 700, damping: 38 } : { duration: 0 }}
            >
              <Token unit={dragUnit} card={cards[dragUnit.code]} mine ready lifted />
            </motion.div>
          )}
          <ArrowsLayer arrows={arrows} revision={`${drag?.iid}|${drag?.moved}|${drag?.over}|${foeAttacker ? foeArrow!.seq : ''}|${foeHeld?.iid}|${foeGrab?.over ? key(foeGrab.over) : ''}`} />
        </>,
        document.body,
      )}
    </div>
    </RollContext.Provider>
  );
}

// ---------------------------------------------------------------------------------------------- pieces

/** Where the dragged hand card will land: a translucent token that glides between squares. */
function DeployPreview({ card, view }: { card: Card; view: { col: number; row: number } }) {
  return (
    <motion.div
      className="pointer-events-none absolute left-0 top-0 z-20"
      style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%` }}
      initial={{ x: `${view.col * 100}%`, y: `${view.row * 100}%`, scale: 0.3, opacity: 0 }}
      animate={{ x: `${view.col * 100}%`, y: `${view.row * 100}%`, scale: 1, opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ type: 'spring', stiffness: 650, damping: 34 }}
    >
      <motion.div className="absolute inset-[5%]" animate={{ opacity: [0.75, 1, 0.75] }} transition={{ duration: 1.1, repeat: Infinity }}>
        <Token unit={previewInstance(card)} card={card} mine ready lifted />
      </motion.div>
    </motion.div>
  );
}

function HpBar({ hp, max }: { hp: number; max: number }) {
  const pct = Math.max(0, Math.min(1, hp / max));
  const color = pct > 0.6 ? 'bg-emerald-400' : pct > 0.3 ? 'bg-amber-400' : 'bg-red-500';
  return (
    <div className="h-[9%] min-h-[4px] w-full overflow-hidden rounded-full bg-black/80 ring-1 ring-black">
      <motion.div className={`h-full origin-left ${color}`} animate={{ scaleX: pct }} transition={{ type: 'spring', stiffness: 160, damping: 22 }} />
    </div>
  );
}

interface TokenProps {
  unit: CardInstance;
  card: Card;
  mine: boolean;
  ready: boolean;
  /** Your unit has nothing left to do this turn */
  spent?: boolean;
  lifted?: boolean;
  lunge?: { seq: number; dx: number; dy: number };
  /** Terrain perk active on its current square */
  perk?: TerrainPerk | null;
}

function Token({ unit, card, mine, ready, spent, lifted, lunge, perk }: TokenProps) {
  const stats = card.unit!;
  const present = useIsPresent();
  const color = COLOR_META[card.colors[0] ?? 'W'];
  const hit = useHit(unit.hp);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    if (hit.id && scope.current) animate(scope.current, shake(hit.amount, 3), { duration: 0.4 });
  }, [hit, animate, scope]);
  useEffect(() => {
    if (lunge && scope.current) animate(scope.current, { x: ['0%', `${lunge.dx * 38}%`, '0%'], y: ['0%', `${lunge.dy * 38}%`, '0%'] }, { duration: 0.32, ease: 'easeOut' });
  }, [lunge?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!present) return <DestroyedToken card={card} unit={unit} />;
  const big = Math.min(hit.amount, 12);

  return (
    <div className="relative h-full w-full">
      <div
        ref={scope}
        className={`relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[18%] border-2 bg-gradient-to-b ${color.art} to-neutral-950 p-[6%] ${
          ready ? 'border-amber-100 shadow-[0_0_14px_2px_rgb(253_230_138/0.55)]' : `cursor-pointer border-black ${lifted ? 'shadow-[0_12px_30px_rgb(0_0_0/0.8)]' : 'shadow-[0_4px_10px_rgb(0_0_0/0.7)]'}`
        } ${spent ? 'opacity-45 grayscale-[70%] brightness-75' : ''}`}
      >
        <div className={`absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t ${mine ? 'from-emerald-500/30' : 'from-red-500/35'} to-transparent`} />
        <span className="relative text-[clamp(0.9rem,3.6vh,2.2rem)] leading-none drop-shadow-[0_3px_6px_rgb(0_0_0/0.8)]">{card.art}</span>
        <div className="relative w-full">
          <HpBar hp={unit.hp} max={stats.hp} />
        </div>
        {hit.id > 0 && (
          <motion.span
            key={`flash-${hit.id}`}
            className="pointer-events-none absolute inset-0 bg-red-500 mix-blend-screen"
            initial={{ opacity: 0.75 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          />
        )}
      </div>
      {/* Numbers on top (attack left, HP right); the HP bar stays at the bottom; range / moves / sleep badges below */}
      <span
        className={`absolute -left-[8%] -top-[8%] z-10 rounded px-[3px] text-[clamp(7px,1.25vh,11px)] font-bold leading-tight tabular-nums ring-1 ${
          unit.bonusDice.length || perk === 'attack' ? 'bg-amber-900/95 text-amber-100 ring-amber-400/70' : 'bg-red-950/95 text-red-100 ring-red-500/60'
        }`}
        title="Attack"
      >
        ⚔{attackLabel(stats.attack, perk === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice)}
      </span>
      <span
        className={`absolute -right-[8%] -top-[8%] z-10 rounded px-[3px] text-[clamp(7px,1.25vh,11px)] font-bold leading-tight tabular-nums ring-1 ${
          unit.hp <= stats.hp / 3 ? 'bg-red-900/95 text-red-100 ring-red-400/70' : 'bg-emerald-950/95 text-emerald-100 ring-emerald-500/60'
        }`}
        title="HP"
      >
        ♥{unit.hp}
      </span>
      {reachBadge(stats, perk === 'range' && stats.range > 1 ? 1 : 0) && (
        <span className="absolute -bottom-[8%] -left-[6%] z-10 whitespace-nowrap rounded bg-sky-900/90 px-[3px] text-[clamp(7px,1.1vh,10px)] font-bold text-sky-100 ring-1 ring-sky-400/50" title={reachText(stats)}>
          {reachBadge(stats, perk === 'range' && stats.range > 1 ? 1 : 0)}
        </span>
      )}
      {/* Shield: a bubble around the token */}
      {unit.shielded && (
        <motion.span
          className="pointer-events-none absolute -inset-[6%] z-10 rounded-[22%] border-2 border-cyan-300/80 bg-cyan-300/10 shadow-[0_0_14px_2px_rgb(103_232_249/0.5)]"
          initial={{ scale: 1.4, opacity: 0 }}
          animate={{ scale: [1, 1.04, 1], opacity: 1 }}
          transition={{ scale: { duration: 1.6, repeat: Infinity }, opacity: { duration: 0.3 } }}
          title="Shielded: immune until its next turn"
        />
      )}
      {unit.shielded && <span className="absolute left-1/2 top-[28%] z-10 -translate-x-1/2 text-[clamp(8px,1.4vh,12px)]">🛡️</span>}
      {perk && card.unit?.terrain && (
        <span className="absolute -left-[8%] top-[34%] z-10 rounded bg-black/80 px-[2px] text-[clamp(7px,1.1vh,10px)] ring-1 ring-lime-400/60" title={`On its terrain: ${PERK_LABEL[perk]}`}>
          {TERRAIN_META[card.unit.terrain.type].icon}
        </span>
      )}
      {unit.summoningSick ? (
        <span className="absolute -bottom-[8%] -right-[6%] z-10 text-[clamp(8px,1.4vh,12px)]">💤</span>
      ) : (
        mine &&
        ready &&
        unit.movesLeft > 0 && (
          <span className="absolute -bottom-[8%] -right-[6%] z-10 rounded bg-emerald-900/90 px-[3px] text-[clamp(7px,1.1vh,10px)] font-bold text-emerald-100 ring-1 ring-emerald-400/50" title="Squares left">
            👣{unit.movesLeft}
          </span>
        )
      )}
      {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={0.6 + big * 0.12} />}
      {hit.id > 0 && (
        <motion.span
          key={`dmg-${hit.id}`}
          className={`pointer-events-none absolute left-1/2 top-0 z-40 -ml-6 w-12 text-center font-display text-[clamp(1rem,3vh,1.6rem)] font-extrabold drop-shadow-[0_2px_4px_rgb(0_0_0/0.95)] ${
            big >= 7 ? 'text-amber-300 [text-shadow:0_0_14px_rgb(251_146_60)]' : big >= 4 ? 'text-orange-400' : 'text-red-400'
          }`}
          initial={{ opacity: 0, scale: 0.4, y: 0 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.4 + big * 0.14, 1 + big * 0.08, 1], y: [0, -12 - big, -24 - big * 1.5, -40 - big * 2] }}
          transition={{ duration: 1.1 + big * 0.04, times: [0, 0.15, 0.6, 1] }}
        >
          -{hit.amount}
        </motion.span>
      )}
    </div>
  );
}

const SHARDS = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 9) * Math.PI * 2 + 0.4;
  return { x: Math.cos(a) * (55 + (i % 3) * 18), y: Math.sin(a) * (55 + (i % 3) * 18) - 10, r: (i % 2 ? 1 : -1) * (120 + i * 25) };
});

/** Played while the token unmounts: lethal damage number, the token shatters into shards, and a "DESTROYED" stamp. */
function DestroyedToken({ card, unit }: { card: Card; unit: CardInstance }) {
  const roll = useContext(RollContext)?.current;
  const lethal = (roll?.kind === 'attack' || roll?.kind === 'spell') && roll.target && unit.pos && roll.target.x === unit.pos.x && roll.target.y === unit.pos.y ? roll.total : null;
  return (
    <div className="relative h-full w-full">
      <motion.div
        className="absolute inset-0 grid place-items-center rounded-[18%] border-2 border-red-500 bg-red-950"
        initial={{ scale: 1, opacity: 1 }}
        animate={{ scale: [1, 1.18, 0.2], opacity: [1, 1, 0], rotate: [0, -6, 18] }}
        transition={{ duration: 0.45, times: [0, 0.3, 1] }}
      >
        <span className="text-[clamp(0.9rem,3.6vh,2.2rem)]">{card.art}</span>
      </motion.div>
      {SHARDS.map((sh, i) => (
        <motion.span
          key={i}
          className="absolute left-[39%] top-[39%] h-[22%] w-[22%] rounded-sm bg-gradient-to-br from-neutral-300 to-red-700"
          style={{ clipPath: i % 2 ? 'polygon(0 0, 100% 30%, 40% 100%)' : 'polygon(20% 0, 100% 60%, 0 100%)' }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: sh.x, y: [0, sh.y, sh.y + 40], rotate: sh.r, opacity: [1, 1, 0] }}
          transition={{ duration: 1, delay: 0.25, ease: [0.2, 0.7, 0.4, 1] }}
        />
      ))}
      <ImpactBurst scale={1.6} />
      {lethal !== null && (
        <motion.span
          className="pointer-events-none absolute left-1/2 top-0 z-40 -ml-6 w-12 text-center font-display text-[clamp(1.1rem,3.4vh,1.9rem)] font-extrabold text-amber-300 drop-shadow-[0_2px_4px_rgb(0_0_0/0.95)]"
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.9, 1.4, 1.2], y: [0, -20, -34, -48] }}
          transition={{ duration: 1.2, times: [0, 0.15, 0.6, 1] }}
        >
          -{lethal}
        </motion.span>
      )}
      <motion.span
        className="pointer-events-none absolute left-1/2 top-1/2 z-50 whitespace-nowrap rounded border-2 border-red-500 bg-black/85 px-1.5 py-0.5 font-display text-[clamp(8px,1.5vh,13px)] font-extrabold tracking-widest text-red-400"
        initial={{ x: '-50%', y: '-50%', scale: 2.6, opacity: 0, rotate: -14 }}
        animate={{ scale: 1, opacity: [0, 1, 1, 0], rotate: -10 }}
        transition={{ duration: 1.2, delay: 0.15, times: [0, 0.2, 0.85, 1] }}
      >
        DESTROYED
      </motion.span>
    </div>
  );
}

const SQUARE_TIP_DELAY_MS = 550;

const TERRAIN_NOTE: Record<Terrain, string> = {
  plains: 'Open ground. Normal movement.',
  forest: 'Dense trees slow most units down.',
  sand: 'Loose sand slows most units down.',
  river: 'Wading across slows most units down.',
  mountain: 'Steep rock: the slowest terrain.',
};

/** Info about a board square: terrain, movement cost, which units are at home there, deploy zone. */
export function SquareTooltip({ terrain, zone, cards, position }: { terrain: Terrain; zone: 'mine' | 'foe' | null; cards: Record<string, Card>; position: string }) {
  const meta = TERRAIN_META[terrain];
  const natives = useMemo(() => Object.values(cards).filter((c) => c.unit?.terrain?.type === terrain), [cards, terrain]);
  const perks = [...new Set(natives.map((c) => c.unit!.terrain!.perk))];
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`pointer-events-none z-50 w-52 rounded-lg border border-neutral-700 bg-neutral-900/95 p-2 text-left text-xs shadow-xl ${position}`}>
      <p className="font-display font-bold text-neutral-100">
        {meta.icon} {meta.label}
      </p>
      <p className="text-neutral-400">{TERRAIN_NOTE[terrain]}</p>
      <p className="mt-1 text-emerald-300">👣 Costs {TERRAIN_COST[terrain]} square{TERRAIN_COST[terrain] > 1 ? 's' : ''} of movement to enter</p>
      {natives.length > 0 && (
        <p className="mt-1 text-lime-300">
          Native units pay 1 and get {perks.map((p) => PERK_LABEL[p]).join(' / ')} here
          <span className="block text-neutral-500">{natives.length} cards, e.g. {natives.slice(0, 3).map((c) => c.name).join(', ')}</span>
        </p>
      )}
      {zone && <p className={`mt-1 ${zone === 'mine' ? 'text-emerald-400' : 'text-red-400'}`}>{zone === 'mine' ? 'Your deploy zone' : 'Enemy deploy zone'}</p>}
    </motion.div>
  );
}

/** `position` replaces the default above/below placement classes (used by the 3D board). */
export function UnitTooltip({ unit, card, mine, below, position, perk }: { unit: CardInstance; card: Card; mine: boolean; below: boolean; position?: string; perk?: TerrainPerk | null }) {
  const s = card.unit!;
  const extra = perk === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice;
  const [min, max] = attackRange(s.attack, extra);
  const bonus = extra.map((d) => `+${d.count}d${d.sides}`).join('');
  return (
    <motion.div
      initial={{ opacity: 0, y: below ? -4 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      className={`pointer-events-none z-50 w-48 rounded-lg border border-neutral-700 bg-neutral-900/95 p-2 text-left text-xs shadow-xl ${position ?? `absolute left-1/2 -translate-x-1/2 ${below ? 'top-full mt-1' : 'bottom-full mb-1'}`}`}
    >
      <p className={`font-display font-bold ${mine ? 'text-emerald-200' : 'text-red-200'}`}>{card.name}</p>
      <p className="mt-1 text-red-300">
        ⚔️ {formatDice(s.attack)}
        {bonus && <span className="text-amber-300">{bonus}</span>} <span className="text-neutral-500">({min}–{max} dmg)</span>
      </p>
      <p className="text-neutral-300">{s.range > 1 ? '🏹' : '🗡️'} {reachText(s, perk === 'range' && s.range > 1 ? 1 : 0)}</p>
      <p className="text-neutral-300">
        👣 {s.speed} ft{mine && !unit.summoningSick ? <span className="text-neutral-500"> · {unit.movesLeft * FEET_PER_SQUARE} ft left</span> : null}
      </p>
      <p className="text-emerald-300">♥ {unit.hp}/{s.hp}</p>
      {s.ability && (
        <p className="mt-1 text-amber-200">
          ✦ {ABILITY_LABEL[s.ability.kind]} {formatDice(s.ability.dice)} <span className="text-neutral-500">({s.ability.cost}){unit.abilityUsed ? ' · used' : ''}</span>
        </p>
      )}
      {s.terrain && (
        <p className={perk ? 'text-lime-300' : 'text-neutral-500'}>
          {TERRAIN_META[s.terrain.type].icon} {TERRAIN_META[s.terrain.type].label}: {PERK_LABEL[s.terrain.perk]}
          {perk ? ' (active)' : ''}
        </p>
      )}
      {unit.shielded && <p className="text-cyan-300">🛡️ Shielded until its next turn</p>}
      {unit.summoningSick && <p className="mt-1 text-neutral-500">Just deployed: acts next turn</p>}
      {!unit.summoningSick && unit.attacked && <p className="mt-1 text-neutral-500">Already attacked this turn</p>}
    </motion.div>
  );
}

function NexusPiece({ hp, mine, view, sq, destroyed }: { hp: number; mine: boolean; view: { col: number; row: number }; sq: Square; destroyed: boolean }) {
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
      style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%`, transform: `translate(${view.col * 100}%, ${view.row * 100}%)` }}
    >
      <div
        ref={scope}
        style={destroyed ? { opacity: 0, transition: 'opacity 0.3s 0.45s' } : undefined}
        className={`absolute inset-[4%] flex flex-col items-center justify-between rounded-full border-2 p-[8%] ${mine ? 'border-emerald-400/70 bg-emerald-950/60' : 'border-red-400/70 bg-red-950/60'}`}
      >
        <motion.span
          className="text-[clamp(1rem,3.8vh,2.3rem)] leading-none"
          animate={{ y: [0, -2, 0], rotate: [0, 4, 0, -4, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        >
          🔮
        </motion.span>
        <div className="w-4/5">
          <HpBar hp={hp} max={25} />
        </div>
        <span className="absolute -top-[14%] rounded bg-black/90 px-1 text-[clamp(8px,1.2vh,11px)] font-bold tabular-nums text-neutral-100">{hp}</span>
        {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={1.2} />}
      </div>
      {destroyed && <NexusExplosion />}
    </div>
  );
}

const NEXUS_SHARDS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const d = 90 + (i % 4) * 35;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: (i % 2 ? 1 : -1) * (200 + i * 30), s: 0.6 + (i % 3) * 0.3 };
});

/** End of the game: the losing Nexus cracks, flashes and blows apart. */
function NexusExplosion() {
  return (
    <div className="pointer-events-none absolute inset-0 z-50">
      <motion.div
        className="absolute inset-[4%] rounded-full bg-white"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: [0, 1, 0], scale: [0.8, 1.3, 3.5] }}
        transition={{ duration: 0.9, delay: 0.35, times: [0, 0.2, 1] }}
      />
      {[0, 0.15, 0.3].map((d) => (
        <motion.div
          key={d}
          className="absolute inset-0 rounded-full border-4 border-violet-300"
          initial={{ scale: 0.6, opacity: 0.9 }}
          animate={{ scale: 6, opacity: 0 }}
          transition={{ duration: 1.1, delay: 0.4 + d, ease: 'easeOut' }}
        />
      ))}
      {NEXUS_SHARDS.map((sh, i) => (
        <motion.span
          key={i}
          className="absolute left-[38%] top-[38%] h-[24%] w-[24%] bg-gradient-to-br from-violet-200 to-fuchsia-700"
          style={{ clipPath: 'polygon(50% 0, 100% 60%, 30% 100%)' }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 0, scale: sh.s }}
          animate={{ x: sh.x, y: [0, sh.y, sh.y + 60], rotate: sh.r, opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.6, delay: 0.4, ease: [0.15, 0.7, 0.4, 1] }}
        />
      ))}
      <ImpactBurst scale={3} color="rgb(196 181 253)" />
      <motion.span
        className="absolute left-1/2 top-1/2 whitespace-nowrap rounded-md border-2 border-violet-400 bg-black/90 px-2 py-1 font-display text-[clamp(10px,2vh,18px)] font-extrabold tracking-widest text-violet-200"
        initial={{ x: '-50%', y: '-50%', scale: 3, opacity: 0, rotate: -8 }}
        animate={{ scale: 1, opacity: 1, rotate: -6 }}
        transition={{ delay: 0.7, type: 'spring', stiffness: 260, damping: 14 }}
      >
        NEXUS DESTROYED
      </motion.span>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- dice

/** Dice tray: tumbling dice, then the result. Re-mounts for every new roll. */
export function DiceTray({ roll, mineId, cards, game }: { roll: DiceRoll | null; mineId: string; cards: Record<string, Card>; game: GameView }) {
  const first = useRef(roll?.seq ?? 0);
  if (!roll || roll.seq === first.current) return <p className="text-center text-xs text-neutral-600">Dice rolls show up here</p>;
  const unit = [...game.you.battlefield, ...game.opponent.battlefield, ...game.you.graveyard, ...game.opponent.graveyard].find((c) => c.iid === roll.iid);
  const spell = roll.spell ? cards[roll.spell] : undefined;
  const name = spell ? spell.name : unit ? cards[unit.code]?.name : 'Unit';
  const label = rollLabel(roll, spell);
  return <DiceResult key={roll.seq} roll={roll} name={name} mine={roll.playerId === mineId} label={label} />;
}

/** What a roll's total means: damage, healed or squares. */
export function rollLabel(roll: DiceRoll, spell?: Card): string {
  if (roll.kind === 'spell') return spell?.spell?.effect === 'heal' ? 'healed' : spell?.spell?.effect === 'haste' ? 'squares' : 'damage';
  return roll.kind === 'attack' ? 'damage' : roll.kind === 'heal' ? 'healed' : 'squares';
}

function DiceResult({ roll, name, mine, label }: { roll: DiceRoll; name: string; mine: boolean; label: string }) {
  const [tumbling, setTumbling] = useState(true);
  const [faces, setFaces] = useState(roll.rolls.map(() => 1));
  const sides = Number(roll.formula.match(/d(\d)/)?.[1] ?? 6);
  useEffect(() => {
    const spin = setInterval(() => setFaces(roll.rolls.map(() => 1 + Math.floor(Math.random() * sides))), 60);
    const stop = setTimeout(() => {
      clearInterval(spin);
      setTumbling(false);
    }, 520);
    return () => {
      clearInterval(spin);
      clearTimeout(stop);
    };
  }, [roll, sides]);
  return (
    <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-2 text-center">
      <p className={`text-xs ${mine ? 'text-emerald-300' : 'text-red-300'}`}>
        {name} · <span className="text-neutral-400">{roll.formula}</span>
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {roll.base > 0 && <span className="font-display text-xl font-bold text-neutral-300">{roll.base}{roll.rolls.length ? ' +' : ''}</span>}
        {(tumbling ? faces : roll.rolls).map((f, i) => (
          <motion.span
            key={i}
            animate={tumbling ? { rotate: [0, 90, 180, 270, 360], y: [0, -6, 0] } : { rotate: 0, scale: [1.4, 1] }}
            transition={tumbling ? { duration: 0.5, repeat: Infinity, ease: 'linear' } : { type: 'spring', stiffness: 400, damping: 12 }}
            className="grid h-9 w-9 place-items-center rounded-lg bg-neutral-100 font-display text-lg font-extrabold text-neutral-900 shadow-[0_3px_0_rgb(0_0_0/0.5)]"
          >
            {f}
          </motion.span>
        ))}
      </div>
      <AnimatePresence>
        {!tumbling && (
          <motion.p initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }} className="font-display text-3xl font-extrabold text-amber-300">
            {roll.total} <span className="text-sm font-normal text-neutral-400">{label}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
