import { Hand } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Card, CardInstance, DiceRoll, Square } from '../../shared/api/types';
import { allSquares, key, terrainAt } from '../../shared/game/board';
import { t } from '../../shared/i18n';
import { ArrowsLayer, type ArrowSpec } from './ArrowsLayer';
import { squareOf, unitLook, useBoardInput, type ArrowTone, type BoardInput, type BoardProps, type Glow } from './boardInput';
import { spot } from './fx/spot';
import { NexusPiece } from './NexusPiece';
import { TerrainCanvas } from './TerrainCanvas';
import { RollContext, Token } from './Token';
import { SquareTooltip, UnitTooltip } from './tooltips';

/** The 3D board registers a picker so hand cards dragged from the DOM find its squares too. */
export const boardPicker: { current: ((px: number, py: number) => string | null) | null } = { current: null };

/** The square under a screen point, on whichever board is mounted. */
export function squareAt(px: number, py: number): string | null {
  if (boardPicker.current) return boardPicker.current(px, py);
  const board = document.querySelector<HTMLElement>('[data-board]');
  const r = board?.getBoundingClientRect();
  if (!board || !r || px < r.left || px > r.right || py < r.top || py > r.bottom) return null;
  const size = Number(board.dataset.board);
  const col = Math.min(size - 1, Math.floor(((px - r.left) / r.width) * size));
  const row = Math.min(size - 1, Math.floor(((py - r.top) / r.height) * size));
  return board.dataset.flip ? `${size - 1 - col},${size - 1 - row}` : `${col},${row}`;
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

const GLOW: Record<Exclude<Glow, null>, string> = { ally: 'cell-ally', 'ally-over': 'cell-ally-over', foe: 'cell-foe', 'foe-over': 'cell-foe-over', range: 'cell-range', held: 'cell-held' };
const ARROW: Record<ArrowTone, string> = { attack: '#ff5d55', move: '#6ff0b0', idle: '#d8d2c2', held: '#ffb05a' };

/** Tooltip of whatever is under the pointer, for both boards. */
export function BoardTips({ input, game, cards }: { input: BoardInput; game: BoardProps['game']; cards: BoardProps['cards'] }) {
  const { hoverUnit, cellTip, zoneOf } = input;
  if (hoverUnit) return <UnitTooltip key={hoverUnit.iid} game={game} unit={hoverUnit} card={cards[hoverUnit.code]} cards={cards} mine={input.myUnits.includes(hoverUnit)} />;
  if (cellTip) return <SquareTooltip key={cellTip} game={game} at={squareOf(cellTip)} zone={zoneOf(squareOf(cellTip))} cards={cards} />;
  return null;
}

/** Dashed border of the squares a unit can walk over: light on a dark line, so it reads on water, grass and rock alike. */
function MoveOutline({ edges, size, toView }: { edges: NonNullable<BoardInput['hoverMove']>; size: number; toView: (s: Square) => { col: number; row: number } }) {
  const flip = toView({ x: 0, y: 0 }).col !== 0;
  let d = '';
  for (const [k, e] of edges) {
    const { col, row } = toView(squareOf(k));
    const [top, bottom, left, right] = flip ? [e.s, e.n, e.e, e.w] : [e.n, e.s, e.w, e.e];
    if (top) d += `M${col} ${row}h1`;
    if (bottom) d += `M${col} ${row + 1}h1`;
    if (left) d += `M${col} ${row}v1`;
    if (right) d += `M${col + 1} ${row}v1`;
  }
  return (
    <svg data-move-outline viewBox={`0 0 ${size} ${size}`} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" strokeLinecap="round" aria-hidden>
      {[...edges.keys()].map((k) => {
        const { col, row } = toView(squareOf(k));
        return <rect key={k} x={col} y={row} width={1} height={1} fill="rgb(255 246 214 / 0.2)" />;
      })}
      <path d={d} stroke="#0a0d18" strokeOpacity={0.85} strokeWidth={6} vectorEffect="non-scaling-stroke" />
      <path d={d} stroke="#fff3d0" strokeWidth={3} strokeDasharray="9 7" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Text size of the plates around the tokens: it follows the size of a square. */
const plateSize = (size: number) => ({ '--plate': `min(${(11.6 / size).toFixed(2)}vh, ${(15.9 / size).toFixed(2)}vw)` }) as CSSProperties;

/**
 * Tactics board (specs 007, 010). Your side is always drawn at the bottom (the view is rotated 180° for the player on row 0).
 * Tokens live in an absolutely positioned layer and move with transforms, so movement animates smoothly.
 */
export function TacticsBoard(props: BoardProps) {
  const { game, cards, aim, strike, onInspect } = props;
  const size = game.size;
  const me = game.you;
  const foe = game.opponent;
  const flip = me.homeRow === 0;
  const toView = (s: Square) => ({ col: flip ? size - 1 - s.x : s.x, row: flip ? size - 1 - s.y : s.y });
  const input = useBoardInput(props, squareAt);
  const { drag, dragUnit, myUnits, foeUnits, held } = input;
  const cell = { width: `${100 / size}%`, height: `${100 / size}%` };
  const at = (s: Square) => {
    const v = toView(s);
    return { ...cell, transform: `translate(${v.col * 100}%, ${v.row * 100}%)` };
  };

  const lunge = (u: CardInstance) => {
    if (!strike?.swing || strike.iid !== u.iid || !u.pos) return undefined;
    const a = toView(u.pos);
    const b = toView(strike.target);
    return { seq: strike.seq, dx: Math.sign(b.col - a.col), dy: Math.sign(b.row - a.row) };
  };

  const arrows: ArrowSpec[] = input.arrows.map((a) => ({
    id: a.id,
    from: `[data-unit="${a.iid}"]`,
    to: a.to === 'pointer' ? 'pointer' : `[data-board-cell="${key(a.to)}"]`,
    color: ARROW[a.tone],
  }));
  const over = drag?.over ? spot(squareOf(drag.over)) : null;
  const side = over?.size ?? (dragUnit ? (spot(dragUnit.pos!)?.size ?? 50) : 50);
  const ghost = drag && { x: (over?.x ?? drag.px) - side * 0.45, y: (over?.y ?? drag.py) - side * 0.45 };

  const rollRef = useRef<DiceRoll | null>(null);
  rollRef.current = game.lastRoll;

  return (
    <RollContext.Provider value={rollRef}>
      <div data-board={size} data-flip={flip || undefined} className="relative aspect-square h-full max-h-full max-w-full select-none narrow:h-[min(100%,calc(100vw-2.2rem))]" style={plateSize(size)}>
        {/* Carved frame around the painted map */}
        <div className="board-frame pointer-events-none absolute -inset-[9px] rounded-[10px]" />
        <div className="absolute inset-0 grid overflow-hidden rounded-[3px]" style={{ gridTemplate: `repeat(${size}, 1fr) / repeat(${size}, 1fr)` }}>
          <TerrainCanvas map={game.terrain} flip={flip} size={size} />
          {allSquares(size).map(({ x: col, y: row }) => {
            const s = toView({ x: col, y: row }); // the rotation is its own inverse
            const square = { x: s.col, y: s.row };
            const k = key(square);
            const zone = input.zoneOf(square);
            const glow = input.glowOf(k);
            return (
              <div key={k} data-cell={k} data-board-cell={k} data-terrain={terrainAt(game.terrain, square)} onPointerEnter={() => input.enterCell(k)} onPointerLeave={() => input.leaveCell(k)} className="relative">
                {/* Deploy zones: the player's colour rises from the home edge */}
                {zone && (
                  <span
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: zone === 'mine' ? 'rgb(60 160 235 / 0.13)' : 'rgb(235 60 50 / 0.13)',
                      boxShadow: row === 1 ? 'inset 0 -2px 0 rgb(255 110 95 / 0.55)' : row === size - 2 ? 'inset 0 2px 0 rgb(110 205 255 / 0.55)' : undefined,
                    }}
                  />
                )}
                <div className={`absolute inset-0 transition-colors duration-150 ${glow ? GLOW[glow] : ''}`} />
              </div>
            );
          })}
        </div>
        {input.hoverMove && <MoveOutline edges={input.hoverMove} size={size} toView={toView} />}
        {/* Pieces */}
        <div className="pointer-events-none absolute inset-0">
          <NexusPiece hp={me.life} mine view={toView(me.nexus)} size={size} sq={me.nexus} destroyed={game.status === 'finished' && me.life <= 0} />
          <NexusPiece hp={foe.life} mine={false} view={toView(foe.nexus)} size={size} sq={foe.nexus} destroyed={game.status === 'finished' && foe.life <= 0} />
          <AnimatePresence>
            {[...myUnits.map((u) => [u, true] as const), ...foeUnits.map((u) => [u, false] as const)].map(([u, mine]) => {
              const v = toView(u.pos!);
              const look = unitLook(props, u, mine);
              const isHeld = held?.iid === u.iid;
              return (
                <motion.div
                  key={u.iid}
                  data-cell={key(u.pos!)}
                  data-unit={u.iid}
                  className={`pointer-events-auto absolute left-0 top-0 ${look.canDrag ? 'cursor-grab' : 'cursor-pointer'}`}
                  // The attacker passes over the pieces it hits
                  style={{ ...cell, zIndex: strike?.iid === u.iid ? 30 : 10 }}
                  initial={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: 0.2, opacity: 0 }}
                  animate={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: isHeld ? 1.15 : 1, opacity: drag?.iid === u.iid && drag.moved && !drag.order ? 0.45 : 1 }}
                  exit={{ opacity: [1, 1, 0], transition: { duration: 1.3, times: [0, 0.85, 1] } }}
                  transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                  onPointerEnter={() => input.setHover(u.iid)}
                  onPointerLeave={() => input.setHover((h) => (h === u.iid ? null : h))}
                  onPointerDown={
                    look.canDrag
                      ? (e: ReactPointerEvent) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          input.startDrag(u, e.nativeEvent);
                        }
                      : undefined
                  }
                  onClick={look.canDrag ? undefined : () => onInspect(u, mine)}
                >
                  <div className={`absolute inset-[7%] ${isHeld ? 'rounded-[20%] shadow-[0_10px_18px_rgb(0_0_0/0.7),0_0_0_3px_rgb(255_176_90/0.9)]' : ''}`}>
                    <Token unit={u} card={cards[u.code]} mine={mine} ready={look.ready} moves={look.moves} spent={look.spent} declared={look.declared} lunge={lunge(u)} />
                  </div>
                  {isHeld && (
                    <span className="pointer-events-none absolute -top-3 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded bg-[#ffb05a] px-1 text-[10px] font-extrabold text-[#2a1405]">
                      <Hand className="h-3 w-3" strokeWidth={2.6} aria-hidden /> {t('held')}
                    </span>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
          {/* Attack range over occupied squares: a red frame on top of the pieces */}
          {input.framed.map((k) => (
            <div key={`rng-${k}`} data-range-frame className="pointer-events-none absolute left-0 top-0 z-20 rounded-[14%] shadow-[inset_0_0_0_2.5px_rgb(255_93_85/0.9)]" style={at(squareOf(k))} />
          ))}
          {aim?.over && aim.card.unit && <DeployPreview card={aim.card} view={toView(squareOf(aim.over))} cell={cell} />}
        </div>

        <BoardTips input={input} game={game} cards={cards} />
        {/* Overlays are portaled to <body>: the board sits inside a container that would offset fixed elements. */}
        {createPortal(
          <>
            {/* Drag ghost: follows the pointer, snaps onto the legal square under it. Bigger than the finger that covers it */}
            {drag?.moved && !drag.order && dragUnit && ghost && (
              <motion.div
                className="pointer-events-none fixed left-0 top-0 z-50"
                style={{ width: side * 0.9, height: side * 0.9 }}
                initial={false}
                animate={{ ...ghost, scale: drag.touch ? 1.45 : over ? 1 : 1.08, opacity: over ? 0.95 : 0.8 }}
                transition={over ? { type: 'spring', stiffness: 700, damping: 38 } : { duration: 0 }}
              >
                <Token unit={dragUnit} card={cards[dragUnit.code]} mine ready lifted />
              </motion.div>
            )}
            <ArrowsLayer arrows={arrows} revision={`${arrows.map((a) => a.id + a.to).join('|')}|${game.version}`} />
          </>,
          document.body,
        )}
      </div>
    </RollContext.Provider>
  );
}

/** Where the card being placed will land: a translucent token that glides between squares. */
function DeployPreview({ card, view, cell }: { card: Card; view: { col: number; row: number }; cell: { width: string; height: string } }) {
  return (
    <motion.div
      className="pointer-events-none absolute left-0 top-0 z-20"
      style={cell}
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
