import { AnimatePresence, motion, useAnimate } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Card, CardInstance, DiceRoll, GameView, Square } from '../../shared/api/types';
import { ABILITY_LABEL, diceRange, FEET_PER_SQUARE, formatDice, inAttackRange, isDeploySquare, key, reachable, SIZE, type BoardPiece } from '../../shared/game/board';
import { ImpactBurst, shake, useHit } from '../../shared/ui/fx';
import { COLOR_META } from '../../shared/ui/theme';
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
}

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
}

const DRAG_THRESHOLD = 6;

export interface SnappedCell {
  key: string;
  rect: DOMRect;
}

/**
 * Valid square closest to the pointer while it is over the board (with a small margin),
 * so drag previews snap to the nearest legal destination.
 */
export function nearestCell(px: number, py: number, valid: Iterable<string>): SnappedCell | null {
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
export function TacticsBoard({ game, cards, myAction, deployHint, deployPreview, onMove, onAttack, onInspect }: Props) {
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
  const boardRef = useRef<HTMLDivElement>(null);
  const dragUnit = drag ? myUnits.find((u) => u.iid === drag.iid) : undefined;

  const reach = useMemo(() => (dragUnit && !dragUnit.summoningSick ? reachable(dragUnit.pos!, me.id, dragUnit.movesLeft, pieces) : new Map<string, number>()), [dragUnit, pieces, me.id]);
  const targets = useMemo(() => {
    if (!dragUnit || dragUnit.attacked || dragUnit.summoningSick) return new Set<string>();
    const range = cards[dragUnit.code].unit!.range;
    return new Set([foe.nexus, ...foeUnits.map((u) => u.pos!)].filter((s) => inAttackRange(dragUnit.pos!, s, range)).map(key));
  }, [dragUnit, cards, foe.nexus, foeUnits]);

  // Hovering one of your units previews its attack range.
  const hoverUnit = !drag && hover ? [...myUnits, ...foeUnits].find((u) => u.iid === hover) : undefined;
  const hoverRange = useMemo(() => {
    if (!hoverUnit) return new Set<string>();
    const range = cards[hoverUnit.code].unit!.range;
    const out = new Set<string>();
    for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) if (inAttackRange(hoverUnit.pos!, { x, y }, range)) out.add(key({ x, y }));
    return out;
  }, [hoverUnit, cards]);

  useEffect(() => {
    if (!drag) return;
    const valid = [...reach.keys(), ...targets];
    const onMoveEvt = (e: PointerEvent) => {
      const snap = nearestCell(e.clientX, e.clientY, valid);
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
    const onUp = (e: PointerEvent) => {
      const d = drag;
      setDrag(null);
      const unit = myUnits.find((u) => u.iid === d.iid);
      if (!unit) return;
      const moved = d.moved || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > DRAG_THRESHOLD;
      if (!moved) return onInspect(unit, true);
      const over = nearestCell(e.clientX, e.clientY, valid)?.key;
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
  }, [drag?.iid, reach, targets]); // eslint-disable-line react-hooks/exhaustive-deps

  const startDrag = (unit: CardInstance) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const cell = (boardRef.current?.getBoundingClientRect().width ?? 450) / SIZE;
    setHover(null);
    setDrag({ iid: unit.iid, x0: e.clientX, y0: e.clientY, px: e.clientX, py: e.clientY, moved: false, over: null, overRect: null, cell });
  };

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

  const cellClass = (s: Square, light: boolean) => {
    const k = key(s);
    if (drag?.moved) {
      if (targets.has(k)) return drag.over === k ? 'bg-red-500/45 ring-2 ring-inset ring-red-400' : 'bg-red-500/25 ring-1 ring-inset ring-red-500/60';
      if (reach.has(k)) return drag.over === k ? 'bg-emerald-400/45 ring-2 ring-inset ring-emerald-300' : 'bg-emerald-500/20';
    }
    if (deployHint && isDeploySquare(me.homeRow, s) && !pieces.some((p) => key(p.pos) === k))
      return deployPreview?.key === k ? 'bg-emerald-400/40 ring-2 ring-inset ring-emerald-300' : 'bg-emerald-500/20 ring-1 ring-inset ring-emerald-500/40';
    if (hoverRange.has(k)) return 'bg-red-500/10';
    return light ? 'bg-neutral-800/40' : 'bg-neutral-900/40';
  };

  return (
    <div ref={boardRef} data-board className="relative aspect-square h-full max-h-full max-w-full select-none rounded-lg border border-neutral-700/70 bg-neutral-950 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.9)]">
      {/* Cells */}
      <div className="absolute inset-0 grid grid-cols-9 grid-rows-9 overflow-hidden rounded-lg">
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
              className={`relative transition-colors duration-150 ${cellClass(s, (col + row) % 2 === 0)} ${mineSide ? 'shadow-[inset_0_0_0_1px_rgb(16_185_129/0.08)]' : foeSide ? 'shadow-[inset_0_0_0_1px_rgb(239_68_68/0.08)]' : ''}`}
            />
          );
        })}
      </div>
      {/* Center line */}
      <div className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-gradient-to-r from-transparent via-amber-500/25 to-transparent" />

      {/* Pieces */}
      <div className="pointer-events-none absolute inset-0">
        <NexusPiece hp={me.life} mine view={toView(me.nexus)} sq={me.nexus} />
        <NexusPiece hp={foe.life} mine={false} view={toView(foe.nexus)} sq={foe.nexus} />
        <AnimatePresence>
          {[...myUnits.map((u) => [u, true] as const), ...foeUnits.map((u) => [u, false] as const)].map(([u, mine]) => {
            const v = toView(u.pos!);
            const def = cards[u.code];
            const canAct = mine && myAction && !u.summoningSick && (u.movesLeft > 0 || !u.attacked);
            return (
              <motion.div
                key={u.iid}
                data-cell={key(u.pos!)}
                data-unit={u.iid}
                className="pointer-events-auto absolute left-0 top-0 z-10"
                style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%` }}
                initial={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: 0.2, opacity: 0 }}
                animate={{ x: `${v.col * 100}%`, y: `${v.row * 100}%`, scale: 1, opacity: drag?.iid === u.iid && drag.moved ? 0.45 : 1 }}
                exit={{ scale: [1, 1.25, 0], rotate: [0, -10, 30], opacity: [1, 1, 0], transition: { duration: 0.55, times: [0, 0.3, 1] } }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                onPointerEnter={() => setHover(u.iid)}
                onPointerLeave={() => setHover((h) => (h === u.iid ? null : h))}
                onPointerDown={canAct ? startDrag(u) : undefined}
                onClick={canAct ? undefined : () => onInspect(u, mine)}
              >
                <div className="absolute inset-[5%]">
                  <Token unit={u} card={def} mine={mine} ready={canAct} lunge={lunge(u)} />
                </div>
                {hover === u.iid && !drag && <UnitTooltip unit={u} card={def} mine={mine} below={v.row < 2} />}
              </motion.div>
            );
          })}
        </AnimatePresence>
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
          <ArrowsLayer arrows={arrows} revision={`${drag?.iid}|${drag?.moved}|${drag?.over}`} />
        </>,
        document.body,
      )}
    </div>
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
  lifted?: boolean;
  lunge?: { seq: number; dx: number; dy: number };
}

function Token({ unit, card, mine, ready, lifted, lunge }: TokenProps) {
  const stats = card.unit!;
  const color = COLOR_META[card.colors[0] ?? 'W'];
  const hit = useHit(unit.hp);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    if (hit.id && scope.current) animate(scope.current, shake(hit.amount, 3), { duration: 0.4 });
  }, [hit, animate, scope]);
  useEffect(() => {
    if (lunge && scope.current) animate(scope.current, { x: ['0%', `${lunge.dx * 38}%`, '0%'], y: ['0%', `${lunge.dy * 38}%`, '0%'] }, { duration: 0.32, ease: 'easeOut' });
  }, [lunge?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="relative h-full w-full">
      <div
        ref={scope}
        className={`relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[18%] border-2 bg-gradient-to-b ${color.art} to-neutral-950 p-[6%] ${mine ? 'border-emerald-400/90' : 'border-red-500/90'} ${
          lifted ? 'shadow-[0_12px_30px_rgb(0_0_0/0.8)]' : 'shadow-[0_4px_10px_rgb(0_0_0/0.7)]'
        } ${ready ? 'cursor-grab ring-2 ring-amber-300/80' : 'cursor-pointer'} ${unit.summoningSick ? 'opacity-70' : ''}`}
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
      {/* Badges */}
      {stats.range > 1 && <span className="absolute -left-[6%] -top-[6%] rounded bg-sky-900/90 px-[3px] text-[clamp(7px,1.1vh,10px)] font-bold text-sky-100 ring-1 ring-sky-400/50">🏹{stats.range}</span>}
      {unit.summoningSick && <span className="absolute -right-[6%] -top-[6%] text-[clamp(8px,1.4vh,12px)]">💤</span>}
      {!unit.summoningSick && mine && ready && unit.movesLeft > 0 && (
        <span className="absolute -bottom-[6%] -right-[6%] rounded bg-emerald-900/90 px-[3px] text-[clamp(7px,1.1vh,10px)] font-bold text-emerald-100 ring-1 ring-emerald-400/50">{unit.movesLeft}</span>
      )}
      {unit.bonusDice.length > 0 && <span className="absolute -right-[6%] -top-[6%] text-[clamp(8px,1.4vh,12px)]">✨</span>}
      {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={0.7} />}
      {hit.id > 0 && (
        <motion.span
          key={`dmg-${hit.id}`}
          className="pointer-events-none absolute left-1/2 top-0 z-40 -ml-5 w-10 text-center font-display text-[clamp(1rem,3vh,1.6rem)] font-extrabold text-red-400 drop-shadow-[0_2px_4px_rgb(0_0_0/0.95)]"
          initial={{ opacity: 0, scale: 0.4, y: 0 }}
          animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.6, 1.2, 1], y: [0, -12, -24, -38] }}
          transition={{ duration: 1.2, times: [0, 0.15, 0.6, 1] }}
        >
          -{hit.amount}
        </motion.span>
      )}
    </div>
  );
}

function UnitTooltip({ unit, card, mine, below }: { unit: CardInstance; card: Card; mine: boolean; below: boolean }) {
  const s = card.unit!;
  const [min, max] = diceRange(s.attack);
  const bonus = unit.bonusDice.map((d) => `+${d.count}d${d.sides}`).join('');
  return (
    <motion.div
      initial={{ opacity: 0, y: below ? -4 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      className={`pointer-events-none absolute left-1/2 z-50 w-48 -translate-x-1/2 rounded-lg border border-neutral-700 bg-neutral-900/95 p-2 text-left text-xs shadow-xl ${below ? 'top-full mt-1' : 'bottom-full mb-1'}`}
    >
      <p className={`font-display font-bold ${mine ? 'text-emerald-200' : 'text-red-200'}`}>{card.name}</p>
      <p className="mt-1 text-red-300">
        ⚔️ {formatDice(s.attack)}
        {bonus && <span className="text-amber-300">{bonus}</span>} <span className="text-neutral-500">({min}–{max} dmg)</span>
      </p>
      <p className="text-neutral-300">{s.range > 1 ? `🏹 Ranged ${s.range} (straight lines)` : '🗡️ Melee (adjacent)'}</p>
      <p className="text-neutral-300">
        👣 {s.speed} ft{mine && !unit.summoningSick ? <span className="text-neutral-500"> · {unit.movesLeft * FEET_PER_SQUARE} ft left</span> : null}
      </p>
      <p className="text-emerald-300">♥ {unit.hp}/{s.hp}</p>
      {s.ability && (
        <p className="mt-1 text-amber-200">
          ✦ {ABILITY_LABEL[s.ability.kind]} {formatDice(s.ability.dice)} <span className="text-neutral-500">({s.ability.cost}){unit.abilityUsed ? ' · used' : ''}</span>
        </p>
      )}
      {unit.summoningSick && <p className="mt-1 text-neutral-500">Just deployed: acts next turn</p>}
      {!unit.summoningSick && unit.attacked && <p className="mt-1 text-neutral-500">Already attacked this turn</p>}
    </motion.div>
  );
}

function NexusPiece({ hp, mine, view, sq }: { hp: number; mine: boolean; view: { col: number; row: number }; sq: Square }) {
  const hit = useHit(hp);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    if (hit.id && scope.current) animate(scope.current, shake(hit.amount, 4), { duration: 0.45 });
  }, [hit, animate, scope]);
  return (
    <div
      data-cell={key(sq)}
      data-target={mine ? 'me' : 'opponent'}
      className="pointer-events-auto absolute left-0 top-0"
      style={{ width: `${100 / SIZE}%`, height: `${100 / SIZE}%`, transform: `translate(${view.col * 100}%, ${view.row * 100}%)` }}
    >
      <div
        ref={scope}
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
        <span className="absolute -bottom-[14%] rounded bg-black/90 px-1 text-[clamp(8px,1.2vh,11px)] font-bold tabular-nums text-neutral-100">{hp}</span>
        {hit.id > 0 && <ImpactBurst key={`burst-${hit.id}`} scale={1.2} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- dice

/** Dice tray: tumbling dice, then the result. Re-mounts for every new roll. */
export function DiceTray({ roll, mineId, cards, game }: { roll: DiceRoll | null; mineId: string; cards: Record<string, Card>; game: GameView }) {
  const first = useRef(roll?.seq ?? 0);
  if (!roll || roll.seq === first.current) return <p className="text-center text-xs text-neutral-600">Dice rolls show up here</p>;
  const unit = [...game.you.battlefield, ...game.opponent.battlefield, ...game.you.graveyard, ...game.opponent.graveyard].find((c) => c.iid === roll.iid);
  const name = unit ? cards[unit.code]?.name : 'Unit';
  const label = roll.kind === 'attack' ? 'damage' : roll.kind === 'heal' ? 'healed' : 'squares';
  return <DiceResult key={roll.seq} roll={roll} name={name} mine={roll.playerId === mineId} label={label} />;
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
        {roll.base > 0 && <span className="font-display text-xl font-bold text-neutral-300">{roll.base} +</span>}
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
