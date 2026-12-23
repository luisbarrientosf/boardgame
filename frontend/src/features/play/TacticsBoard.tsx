import { Hand } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Card, CardInstance, DiceRoll, GameView, Square } from '../../shared/api/types';
import { inAttackRange, isDeploySquare, key, moveRegion, outlineEdges, perkOf, reachOf, reachable, SIZE, terrainAt, type BoardPiece, type UnitActions, type UnitOrder } from '../../shared/game/board';
import type { FoeGrab } from './useGame';
import { ArrowsLayer, type ArrowSpec } from './ArrowsLayer';
import { NexusPiece } from './NexusPiece';
import { TerrainCanvas } from './TerrainCanvas';
import { RollContext, Token } from './Token';
import { SQUARE_TIP_DELAY_MS, SquareTooltip, UnitTooltip } from './tooltips';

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
  /** Dice are rolling or a blow is landing: no tooltips in the way */
  busy?: boolean;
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
export function TacticsBoard({ game, cards, myAction, deployHint, deployPreview, onMove, onAttack, onInspect, order, onOrderEnd, foeArrow, onGrab, foeGrab, unitActions, spellAim, busy }: Props) {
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
    const color = drag.over && targets.has(drag.over) ? '#ff5d55' : drag.over && reach.has(drag.over) ? '#6ff0b0' : '#d8d2c2';
    arrows.push({ from: `[data-unit="${drag.iid}"]`, to: drag.over ? `[data-board-cell="${drag.over}"]` : 'pointer', color });
  }

  const foeHeld = foeGrab ? foeUnits.find((u) => u.iid === foeGrab.iid) : undefined;
  if (foeHeld && foeGrab?.over) arrows.push({ from: `[data-unit="${foeHeld.iid}"]`, to: `[data-board-cell="${key(foeGrab.over)}"]`, color: '#ffb05a' });
  const foeAttacker = foeArrow ? foeUnits.find((u) => u.iid === foeArrow.iid) : undefined;
  if (foeAttacker) arrows.push({ from: `[data-unit="${foeAttacker.iid}"]`, to: `[data-board-cell="${key(foeArrow!.target)}"]`, color: '#ff5d55' });

  /** Highlight drawn over the terrain tile (empty string = just the terrain) */
  const cellClass = (s: Square) => {
    const k = key(s);
    if (spellAim?.keys.has(k)) return `${spellAim.hostile ? 'cell-foe' : 'cell-ally'}${spellAim.over === k ? '-over' : ''}`;
    if (drag?.moved) {
      if (targets.has(k)) return drag.over === k ? 'cell-foe-over' : 'cell-foe';
      if (reach.has(k)) return drag.over === k ? 'cell-ally-over' : `cell-ally${dragRange.has(k) ? ' outline-1 -outline-offset-4 outline-dashed outline-[#ff8f7a]/70' : ''}`;
      if (dragRange.has(k)) return 'cell-range';
    }
    if (deployHint && isDeploySquare(me.homeRow, s) && !pieces.some((p) => key(p.pos) === k)) return deployPreview?.key === k ? 'cell-ally-over' : 'cell-ally';
    if (foeHeld && foeGrab?.over && key(foeGrab.over) === k) return 'cell-held';
    if (foeAttacker && key(foeArrow!.target) === k) return 'cell-foe-over';
    if (!spellAim && hoverRange.has(k)) return 'cell-range';
    return '';
  };

  const rollRef = useRef<DiceRoll | null>(null);
  rollRef.current = game.lastRoll;

  return (
    <RollContext.Provider value={rollRef}>
    <div ref={boardRef} data-board className="relative aspect-square h-full max-h-full max-md:h-[min(100%,calc(100vw-2.4rem))] max-w-full select-none">
      {/* Carved frame around the painted map */}
      <div className="board-frame pointer-events-none absolute -inset-[9px] rounded-[10px]" />
      {/* Cells */}
      <div className="absolute inset-0 grid grid-cols-9 grid-rows-9 overflow-hidden rounded-[3px]">
        <TerrainCanvas map={game.terrain} flip={flip} />
        {Array.from({ length: SIZE * SIZE }, (_, i) => {
          const col = i % SIZE;
          const row = Math.floor(i / SIZE);
          const s = toSquare(col, row);
          const mineSide = isDeploySquare(me.homeRow, s);
          const foeSide = isDeploySquare(foe.homeRow, s);
          return (
            <div
              key={i}
              data-cell={key(s)}
              data-board-cell={key(s)}
              data-terrain={terrainAt(game.terrain, s)}
              onPointerEnter={() => enterCell(key(s))}
              onPointerLeave={() => leaveCell(key(s))}
              className="relative"
            >
              {/* Deploy zones: the player's colour rises from the home edge */}
              {(mineSide || foeSide) && (
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: mineSide ? 'rgb(60 160 235 / 0.13)' : 'rgb(235 60 50 / 0.13)',
                    boxShadow: row === 1 ? 'inset 0 -2px 0 rgb(255 110 95 / 0.55)' : row === SIZE - 2 ? 'inset 0 2px 0 rgb(110 205 255 / 0.55)' : undefined,
                  }}
                />
              )}
              <div className={`absolute inset-0 transition-colors duration-150 ${cellClass(s)}`} />
              {(() => {
                const e = !drag && !spellAim ? hoverMove?.get(key(s)) : undefined;
                if (!e) return null;
                const [top, bottom, left, right] = flip ? [e.s, e.n, e.e, e.w] : [e.n, e.s, e.w, e.e];
                return (
                  <div
                    data-move-outline
                    className="pointer-events-none absolute inset-0 border-dashed border-[#fff3d0]/90"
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
                style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%`, zIndex: hover === u.iid && !drag ? 45 : undefined }}
                initial={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: 0.2, opacity: 0 }}
                animate={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: foeHeld?.iid === u.iid ? 1.15 : 1, opacity: drag?.iid === u.iid && drag.moved ? 0.45 : 1 }}
                exit={{ opacity: [1, 1, 0], transition: { duration: 1.3, times: [0, 0.85, 1] } }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                onPointerEnter={() => setHover(u.iid)}
                onPointerLeave={() => setHover((h) => (h === u.iid ? null : h))}
                onPointerDown={canAct ? startDrag(u) : undefined}
                onClick={canAct ? undefined : () => onInspect(u, mine)}
              >
                <div className={`absolute inset-[7%] ${foeHeld?.iid === u.iid ? 'rounded-[20%] shadow-[0_10px_18px_rgb(0_0_0/0.7),0_0_0_3px_rgb(255_176_90/0.9)]' : ''}`}>
                  <Token unit={u} card={def} mine={mine} ready={ready} spent={spent} lunge={lunge(u)} perk={perkOf(game, def, u)} />
                </div>
                {foeHeld?.iid === u.iid && (
                  <span className="pointer-events-none absolute -top-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap inline-flex items-center gap-1 rounded bg-[#ffb05a] px-1 text-[10px] font-extrabold text-[#2a1405]">
                    <Hand className="h-3 w-3" strokeWidth={2.6} aria-hidden /> held
                  </span>
                )}
                {hover === u.iid && !drag && !busy && <UnitTooltip unit={u} card={def} mine={mine} below={v.row < 2} perk={perkOf(game, def, u)} />}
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
                className="pointer-events-none absolute left-0 top-0 z-20 rounded-[14%] shadow-[inset_0_0_0_2.5px_rgb(255_93_85/0.9)]"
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
      <motion.div className="absolute inset-[7%]" animate={{ opacity: [0.7, 1, 0.7] }} transition={{ duration: 1.1, repeat: Infinity }}>
        <Token unit={previewInstance(card)} card={card} mine ready lifted />
      </motion.div>
    </motion.div>
  );
}
