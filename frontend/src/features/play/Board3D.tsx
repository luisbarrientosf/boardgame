import { Billboard, Html as DreiHtml, Line } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import * as THREE from 'three';
import type { Card, CardInstance, DiceRoll, GameView, Square, TerrainPerk } from '../../shared/api/types';
import { attackLabel, inAttackRange, isDeploySquare, key, moveRegion, outlineEdges, perkOf, reachBadge, reachOf, reachable, SIZE, TERRAIN_META, terrainAt, type BoardPiece, type TerrainMap, type UnitActions, type UnitOrder } from '../../shared/game/board';
import { ALL_SQUARES, boardPicker, type FoeArrow, type SpellAim } from './TacticsBoard';
import { SquareTooltip, UnitTooltip } from './tooltips';
import type { FoeGrab } from './useGame';

/**
 * Stable DOM layer for drei <Html> labels. Without an explicit portal drei appends labels to the canvas parent
 * it reads from the event system, which changes once after mount and drops labels created in the first frame.
 */
const htmlLayer: { current: HTMLDivElement | null } = { current: null };
// Stable ref callback that never clears the layer: an inline callback is re-run (null, then the element) on every
// render, and a label rendered in between would attach somewhere else and later fail to detach.
const setHtmlLayer = (el: HTMLDivElement | null) => {
  if (el) htmlLayer.current = el;
};
function Html(props: ComponentProps<typeof DreiHtml>) {
  return <DreiHtml portal={htmlLayer as React.RefObject<HTMLElement>} {...props} />;
}

/**
 * Tactics board rendered with three.js (react-three-fiber). Same rules and callbacks as the 2D board:
 * drag your token to move (green) or attack (red), click any token for its card, drop hand cards on deploy squares.
 */
interface Props {
  game: GameView;
  cards: Record<string, Card>;
  myAction: boolean;
  deployHint: boolean;
  deployPreview?: { card: Card; key: string } | null;
  onMove: (unit: CardInstance, to: Square) => void;
  onAttack: (unit: CardInstance, target: Square) => void;
  onInspect: (unit: CardInstance, mine: boolean) => void;
  order?: UnitOrder | null;
  onOrderEnd?: () => void;
  foeArrow?: FoeArrow | null;
  onGrab?: (iid: string | null, over?: Square | null) => void;
  foeGrab?: FoeGrab | null;
  unitActions?: Record<string, UnitActions>;
  spellAim?: SpellAim | null;
}

const HALF = (SIZE - 1) / 2;
const NEXUS_MAX = 25;
const DRAG_THRESHOLD = 6;

interface Picker {
  /** Screen point -> world point on the table plane (y = 0) */
  world: (px: number, py: number) => THREE.Vector3 | null;
  /** World point -> screen point (client pixels) */
  screen: (w: THREE.Vector3) => { x: number; y: number };
}

export default function Board3D(props: Props) {
  const { game, cards, myAction, deployHint, deployPreview, onMove, onAttack, onInspect, order, onOrderEnd, foeArrow, onGrab, foeGrab, unitActions, spellAim } = props;
  const me = game.you;
  const foe = game.opponent;
  const flip = me.homeRow === 0;
  const toWorld = (s: Square) => {
    const col = flip ? SIZE - 1 - s.x : s.x;
    const row = flip ? SIZE - 1 - s.y : s.y;
    return new THREE.Vector3(col - HALF, 0, row - HALF);
  };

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

  const picker = useRef<Picker | null>(null);
  /** Nearest valid square (by world distance) to a screen point over the table. */
  const snap = (px: number, py: number, valid: Iterable<string>, maxCells?: number): string | null => {
    const p = picker.current?.world(px, py);
    if (!p || Math.abs(p.x) > HALF + 1.1 || Math.abs(p.z) > HALF + 1.1) return null;
    let best: { k: string; d: number } | null = null;
    for (const k of valid) {
      const [x, y] = k.split(',').map(Number);
      const d = toWorld({ x, y }).distanceTo(p);
      if (!best || d < best.d) best = { k, d };
    }
    if (best && maxCells !== undefined && best.d > maxCells) return null;
    return best?.k ?? null;
  };
  // Hand cards dragged from the DOM snap through this picker while the 3D board is mounted.
  useEffect(() => {
    boardPicker.current = snap;
    // Dev-only hook so smoke tests can find squares on the canvas.
    if (import.meta.env.DEV) (window as unknown as { __board3d?: unknown }).__board3d = { cell: (x: number, y: number) => picker.current?.screen(toWorld({ x, y })) };
    return () => {
      boardPicker.current = null;
    };
  });

  // ---------------------------------------------------------------- dragging tokens
  const [drag, setDrag] = useState<{ iid: string; x0: number; y0: number; moved: boolean; over: string | null; order?: UnitOrder['kind']; aim?: THREE.Vector3 | null } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  // Square tooltip after the pointer rests on a square
  const [cellTip, setCellTip] = useState<string | null>(null);
  const cellTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enterCell = (k: string) => {
    if (cellTimer.current) clearTimeout(cellTimer.current);
    setCellTip(null);
    cellTimer.current = setTimeout(() => setCellTip(k), 550);
  };
  const leaveCell = (k: string) => {
    if (cellTimer.current) clearTimeout(cellTimer.current);
    setCellTip((t) => (t === k ? null : t));
  };
  useEffect(() => () => void (cellTimer.current && clearTimeout(cellTimer.current)), []);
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

  // While moving a unit: its attack range from the square it would land on (faint red), even after attacking.
  const dragRange = useMemo(() => {
    const out = new Set<string>();
    if (!dragUnit || !drag?.moved || drag.order === 'attack' || !dragUnit.pos) return out;
    const from = drag.over && reach.has(drag.over) ? (([x, y]) => ({ x, y }))(drag.over.split(',').map(Number)) : dragUnit.pos;
    const range = reachOf(game, cards[dragUnit.code], { ...dragUnit, pos: from });
    for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) if (inAttackRange(from, { x, y }, range)) out.add(key({ x, y }));
    return out;
  }, [dragUnit, drag?.moved, drag?.order, drag?.over, reach, game, cards]);

  // An order from the card preview turns into a "virtual drag" that follows the pointer.
  useEffect(() => {
    if (order) {
      setHover(null);
      setDrag({ iid: order.iid, x0: 0, y0: 0, moved: true, over: null, order: order.kind });
    } else setDrag((d) => (d?.order ? null : d));
  }, [order?.iid, order?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!drag) return;
    const valid = [...reach.keys(), ...targets];
    // Only the square under the pointer counts (its own square or an illegal one means "no target").
    const validSet = new Set(valid);
    const pick = (x: number, y: number) => {
      const k = snap(x, y, ALL_SQUARES, 0.75);
      return k && validSet.has(k) ? k : null;
    };
    const move = (e: PointerEvent) => {
      const over = pick(e.clientX, e.clientY);
      const aim = picker.current?.world(e.clientX, e.clientY) ?? null;
      setDrag((d) => d && { ...d, moved: d.moved || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > DRAG_THRESHOLD, over, aim });
    };
    if (drag.order) {
      const down = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const unit = myUnits.find((u) => u.iid === drag.iid);
        setDrag(null);
        onOrderEnd?.();
        if (e.button !== 0) return; // right click cancels, like Esc
        const over = pick(e.clientX, e.clientY);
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
      window.addEventListener('pointermove', move);
      window.addEventListener('keydown', onKey);
      const t = setTimeout(() => window.addEventListener('pointerdown', down, true));
      return () => {
        clearTimeout(t);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', down, true);
      };
    }
    const up = (e: PointerEvent) => {
      const d = drag;
      setDrag(null);
      const unit = myUnits.find((u) => u.iid === d.iid);
      if (!unit) return;
      if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) <= DRAG_THRESHOLD) return onInspect(unit, true);
      const over = pick(e.clientX, e.clientY);
      if (!over) return;
      const [x, y] = over.split(',').map(Number);
      if (targets.has(over)) onAttack(unit, { x, y });
      else if (reach.has(over)) onMove(unit, { x, y });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [drag?.iid, drag?.order, reach, targets]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // ---------------------------------------------------------------- highlights
  const hoverUnit = !drag && hover ? [...myUnits, ...foeUnits].find((u) => u.iid === hover) : undefined;
  const occupied = new Set(pieces.map((p) => key(p.pos)));
  // Hovered unit's movement range: dashed grey outline along the region's border
  const moveOutline = useMemo(() => {
    if (!hoverUnit || drag || spellAim) return [] as [THREE.Vector3, THREE.Vector3][];
    const segs: [THREE.Vector3, THREE.Vector3][] = [];
    const y = 0.005;
    for (const [k, e] of outlineEdges(moveRegion(game, cards, hoverUnit))) {
      const [x, z] = k.split(',').map(Number);
      const c = toWorld({ x, y: z });
      // World corners of the square; which world side a square edge maps to depends on the flip
      const n = flip ? c.z + 0.5 : c.z - 0.5;
      const s = flip ? c.z - 0.5 : c.z + 0.5;
      const w = flip ? c.x + 0.5 : c.x - 0.5;
      const ea = flip ? c.x - 0.5 : c.x + 0.5;
      if (e.n) segs.push([new THREE.Vector3(w, y, n), new THREE.Vector3(ea, y, n)]);
      if (e.s) segs.push([new THREE.Vector3(w, y, s), new THREE.Vector3(ea, y, s)]);
      if (e.w) segs.push([new THREE.Vector3(w, y, n), new THREE.Vector3(w, y, s)]);
      if (e.e) segs.push([new THREE.Vector3(ea, y, n), new THREE.Vector3(ea, y, s)]);
    }
    return segs;
  }, [hoverUnit, drag, spellAim, game, cards, flip]); // eslint-disable-line react-hooks/exhaustive-deps
  const cellColor = (s: Square, dark: boolean): { color: string; glow: number } => {
    const k = key(s);
    if (spellAim?.keys.has(k)) {
      const over = spellAim.over === k;
      return spellAim.hostile ? { color: over ? '#f87171' : '#7f1d1d', glow: over ? 0.9 : 0.45 } : { color: over ? '#6ee7b7' : '#065f46', glow: over ? 0.8 : 0.35 };
    }
    if (drag?.moved) {
      if (targets.has(k)) return { color: drag.over === k ? '#f87171' : '#7f1d1d', glow: drag.over === k ? 0.9 : 0.45 };
      if (reach.has(k)) return { color: drag.over === k ? '#6ee7b7' : '#065f46', glow: drag.over === k ? 0.8 : 0.35 };
      if (dragRange.has(k)) return { color: '#450a0a', glow: 0.25 };
    }
    if (deployHint && isDeploySquare(me.homeRow, s) && !occupied.has(k)) return { color: deployPreview?.key === k ? '#6ee7b7' : '#065f46', glow: deployPreview?.key === k ? 0.8 : 0.35 };
    if (foeGrab?.over && key(foeGrab.over) === k && foeUnits.some((u) => u.iid === foeGrab.iid)) return { color: '#9a3412', glow: 0.7 };
    if (!spellAim && hoverUnit && inAttackRange(hoverUnit.pos!, s, reachOf(game, cards[hoverUnit.code], hoverUnit))) return { color: '#450a0a', glow: 0.25 };
    const hex = TERRAIN_META[terrainAt(game.terrain, s)].hex;
    return { color: dark ? hex[0] : hex[1], glow: 0 };
  };

  // ---------------------------------------------------------------- deaths (units that just left the board)
  const prevUnits = useRef<Map<string, { unit: CardInstance; mine: boolean }>>(new Map());
  const [dying, setDying] = useState<{ id: string; card: Card; at: THREE.Vector3; lethal: number | null }[]>([]);
  useEffect(() => {
    const now = new Map<string, { unit: CardInstance; mine: boolean }>([
      ...myUnits.map((u): [string, { unit: CardInstance; mine: boolean }] => [u.iid, { unit: u, mine: true }]),
      ...foeUnits.map((u): [string, { unit: CardInstance; mine: boolean }] => [u.iid, { unit: u, mine: false }]),
    ]);
    const gone = [...prevUnits.current.values()].filter((p) => !now.has(p.unit.iid) && p.unit.pos);
    if (gone.length) {
      const roll = game.lastRoll;
      setDying((d) => [
        ...d,
        ...gone.map((g) => ({
          id: `${g.unit.iid}-${game.version}`,
          card: cards[g.unit.code],
          at: toWorld(g.unit.pos!),
          lethal: (roll?.kind === 'attack' || roll?.kind === 'spell') && roll.target && roll.target.x === g.unit.pos!.x && roll.target.y === g.unit.pos!.y ? roll.total : null,
        })),
      ]);
    }
    prevUnits.current = now;
  }, [game.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const lunge = (u: CardInstance) => {
    const r = game.lastRoll;
    if (!r || r.kind !== 'attack' || r.iid !== u.iid || !r.target || !u.pos) return null;
    const dir = toWorld(r.target).sub(toWorld(u.pos)).normalize();
    return { seq: r.seq, dir };
  };

  const ghostKey = drag?.moved ? drag.over : null;

  return (
    <div className="relative h-full w-full">
      <div ref={setHtmlLayer} className="pointer-events-none absolute inset-0 z-10 overflow-visible" />
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 38, position: [0, 11, 9.5] }} gl={{ antialias: true }} onPointerMissed={() => setHover(null)}>
        <CameraRig picker={picker} />
        <color attach="background" args={['#0a0a0a']} />
        <fog attach="fog" args={['#0a0a0a', 16, 30]} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[4, 12, 7]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
        <pointLight position={[0, 4, -6]} intensity={14} color="#ef4444" distance={12} />
        <pointLight position={[0, 4, 6]} intensity={14} color="#34d399" distance={12} />

        {/* Table */}
        <mesh position={[0, -0.2, 0]} receiveShadow>
          <boxGeometry args={[SIZE + 0.7, 0.3, SIZE + 0.7]} />
          <meshStandardMaterial color="#0c0a09" roughness={0.8} />
        </mesh>
        {Array.from({ length: SIZE * SIZE }, (_, i) => {
          const col = i % SIZE;
          const row = Math.floor(i / SIZE);
          const s: Square = { x: flip ? SIZE - 1 - col : col, y: flip ? SIZE - 1 - row : row };
          const { color, glow } = cellColor(s, (col + row) % 2 === 1);
          return (
            <mesh
              key={i}
              position={[col - HALF, -0.04, row - HALF]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow
              onPointerOver={(e) => {
                e.stopPropagation();
                enterCell(key(s));
              }}
              onPointerOut={() => leaveCell(key(s))}
            >
              <planeGeometry args={[0.96, 0.96]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.9} />
            </mesh>
          );
        })}

        <TerrainProps terrain={game.terrain} flip={flip} />
        {moveOutline.map(([a, b], i) => (
          <Line key={i} points={[a, b]} color="#d4d4d4" lineWidth={2} dashed dashSize={0.12} gapSize={0.08} transparent opacity={0.85} />
        ))}

        {cellTip && !drag && !spellAim && !deployHint && !hover && (() => {
          const [x, y] = cellTip.split(',').map(Number);
          const at = toWorld({ x, y });
          return (
            <Html position={[at.x + 0.5, 0.1, at.z]} zIndexRange={[70, 60]} style={{ pointerEvents: 'none' }}>
              <div className="-translate-y-1/2 pl-2">
                <SquareTooltip
                  terrain={terrainAt(game.terrain, { x, y })}
                  zone={isDeploySquare(me.homeRow, { x, y }) ? 'mine' : isDeploySquare(foe.homeRow, { x, y }) ? 'foe' : null}
                  cards={cards}
                  position="relative"
                />
              </div>
            </Html>
          );
        })()}

        <Nexus3D at={toWorld(me.nexus)} hp={me.life} mine destroyed={game.status === 'finished' && me.life <= 0} />
        <Nexus3D at={toWorld(foe.nexus)} hp={foe.life} mine={false} destroyed={game.status === 'finished' && foe.life <= 0} />

        {[...myUnits.map((u) => [u, true] as const), ...foeUnits.map((u) => [u, false] as const)].map(([u, mine]) => {
          const myTurnNow = game.awaitingPlayerId === me.id && game.status === 'playing';
          const acts = unitActions?.[u.iid];
          const canAct = mine && myAction && !!acts?.drag;
          const ready = mine && myTurnNow && !!acts?.any;
          const spent = mine && myTurnNow && !acts?.any;
          return (
            <Token3D
              key={u.iid}
              unit={u}
              card={cards[u.code]}
              mine={mine}
              ready={ready}
              spent={spent}
              perk={perkOf(game, cards[u.code], u)}
              at={toWorld(u.pos!)}
              dimmed={drag?.iid === u.iid && drag.moved}
              lunge={lunge(u)}
              lifted={!mine && foeGrab?.iid === u.iid}
              hovered={hover === u.iid && !drag}
              onHover={(h) => setHover((cur) => (h ? u.iid : cur === u.iid ? null : cur))}
              onPress={
                canAct
                  ? (e) => {
                      e.stopPropagation();
                      setHover(null);
                      setDrag({ iid: u.iid, x0: e.nativeEvent.clientX, y0: e.nativeEvent.clientY, moved: false, over: null });
                    }
                  : undefined
              }
              onClick={canAct ? undefined : () => onInspect(u, mine)}
            />
          );
        })}

        {/* Drag ghost snapped to the chosen square + path line */}
        {dragUnit && ghostKey && (
          <>
            <GhostToken card={cards[dragUnit.code]} at={toWorld({ x: Number(ghostKey.split(',')[0]), y: Number(ghostKey.split(',')[1]) })} attack={targets.has(ghostKey)} />
            <ArcArrow3D
              from={toWorld(dragUnit.pos!)}
              to={toWorld({ x: Number(ghostKey.split(',')[0]), y: Number(ghostKey.split(',')[1]) })}
              color={targets.has(ghostKey) ? '#ef4444' : '#34d399'}
            />
          </>
        )}
        {/* Opponent is holding one of their units */}
        {(() => {
          const held = foeGrab ? foeUnits.find((u) => u.iid === foeGrab.iid) : undefined;
          if (!held || !foeGrab?.over) return null;
          return <ArcArrow3D from={toWorld(held.pos!)} to={toWorld(foeGrab.over)} color="#fb923c" dashed />;
        })()}
        {/* Opponent attack being rolled */}
        {(() => {
          const attacker = foeArrow ? foeUnits.find((u) => u.iid === foeArrow.iid) : undefined;
          return attacker ? <ArcArrow3D key={foeArrow!.seq} from={toWorld(attacker.pos!)} to={toWorld(foeArrow!.target)} color="#f43f5e" width={5} ring /> : null;
        })()}
        {/* Dragging or aiming at no legal square yet: amber arc to the pointer */}
        {dragUnit && drag?.moved && !ghostKey && drag.aim && (
          <ArcArrow3D from={toWorld(dragUnit.pos!)} to={drag.aim} color="#fbbf24" dashed />
        )}
        {deployPreview && <GhostToken card={deployPreview.card} at={toWorld({ x: Number(deployPreview.key.split(',')[0]), y: Number(deployPreview.key.split(',')[1]) })} attack={false} />}

        {dying.map((d) => (
          <DeathFx3D key={d.id} card={d.card} at={d.at} lethal={d.lethal} onDone={() => setDying((list) => list.filter((x) => x.id !== d.id))} />
        ))}
      </Canvas>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- terrain

/** Simple props on terrain squares: small trees in forests, rocks on mountains, ripples on rivers, dunes on sand. */
function TerrainProps({ terrain, flip }: { terrain: TerrainMap; flip: boolean }) {
  const items = useMemo(() => {
    const out: { kind: string; x: number; z: number; i: number }[] = [];
    if (!terrain) return out;
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const t = terrainAt(terrain, { x, y });
        if (t === 'plains') continue;
        const col = flip ? SIZE - 1 - x : x;
        const row = flip ? SIZE - 1 - y : y;
        out.push({ kind: t, x: col - HALF, z: row - HALF, i: x * 31 + y * 17 });
      }
    return out;
  }, [terrain, flip]);
  return (
    <group>
      {items.map(({ kind, x, z, i }) => {
        if (kind === 'forest')
          return (
            <group key={`${x},${z}`}>
              {[
                [-0.34, -0.32, 0.3],
                [0.34, -0.3, 0.24],
                [0.32, 0.33, 0.2],
              ].map(([dx, dz, h], j) => (
                <group key={j} position={[x + dx, 0, z + dz]}>
                  <mesh position={[0, 0.03, 0]}>
                    <cylinderGeometry args={[0.025, 0.03, 0.06, 6]} />
                    <meshStandardMaterial color="#3f2a14" />
                  </mesh>
                  <mesh position={[0, 0.06 + h / 2, 0]} castShadow>
                    <coneGeometry args={[0.1, h, 7]} />
                    <meshStandardMaterial color={j % 2 ? '#166534' : '#15803d'} roughness={0.8} />
                  </mesh>
                </group>
              ))}
            </group>
          );
        if (kind === 'mountain')
          return (
            <group key={`${x},${z}`}>
              {[
                [-0.3, -0.3, 0.34, 0.17],
                [0.3, -0.32, 0.24, 0.13],
                [0.33, 0.3, 0.2, 0.11],
              ].map(([dx, dz, h, r], j) => (
                <mesh key={j} position={[x + dx, h / 2 - 0.04, z + dz]} castShadow>
                  <coneGeometry args={[r, h, 5]} />
                  <meshStandardMaterial color={j === 0 ? '#78716c' : '#57534e'} roughness={0.95} flatShading />
                </mesh>
              ))}
            </group>
          );
        if (kind === 'river')
          return (
            <mesh key={`${x},${z}`} position={[x, -0.03, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.96, 0.5]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.25} transparent opacity={0.35} roughness={0.2} metalness={0.3} />
            </mesh>
          );
        // sand: a couple of low dunes
        return (
          <group key={`${x},${z}`}>
            {[
              [-0.3, 0.3],
              [0.3, -0.28],
            ].map(([dx, dz], j) => (
              <mesh key={j} position={[x + dx, -0.04, z + dz]} scale={[1, 0.35, 0.7]}>
                <sphereGeometry args={[0.14 + ((i + j) % 3) * 0.02, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshStandardMaterial color="#b08a4a" roughness={1} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/** Translucent pulsing bubble around a shielded token. */
function ShieldBubble() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.03);
  });
  return (
    <mesh ref={ref} position={[0, 0.18, 0]}>
      <sphereGeometry args={[0.52, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={0.6} transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

// ------------------------------------------------------------------------------------------- camera / picking

function CameraRig({ picker }: { picker: React.RefObject<Picker | null> }) {
  const { camera, size, gl } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const d = 12.6 * Math.max(1, 1.25 / aspect);
    camera.position.set(0, d * 0.86, d * 0.5);
    camera.lookAt(0, 0, 0.2);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  useEffect(() => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ray = new THREE.Raycaster();
    picker.current = {
      world: (px, py) => {
        const r = gl.domElement.getBoundingClientRect();
        if (!r.width) return null;
        ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1), camera);
        const hit = new THREE.Vector3();
        return ray.ray.intersectPlane(plane, hit) ? hit : null;
      },
      screen: (w) => {
        const r = gl.domElement.getBoundingClientRect();
        const v = w.clone().project(camera);
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      },
    };
  }, [camera, gl, picker]);
  return null;
}

// ------------------------------------------------------------------------------------------- textures

const artCache = new Map<string, THREE.CanvasTexture>();
function artTexture(art: string, tint: string) {
  const k = `${art}|${tint}`;
  const cached = artCache.get(k);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  g.addColorStop(0, tint);
  g.addColorStop(1, '#0a0a0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.font = `${size * 0.56}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(art, size / 2, size / 2 + size * 0.04);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  artCache.set(k, tex);
  return tex;
}

const TINT: Record<string, string> = { W: '#78716c', U: '#1e3a8a', B: '#3b0764', R: '#7f1d1d', G: '#14532d' };

// ------------------------------------------------------------------------------------------- tokens

function HpBar3D({ hp, max, y, z = 0, width = 0.7 }: { hp: number; max: number; y: number; z?: number; width?: number }) {
  const pct = Math.max(0, Math.min(1, hp / max));
  const fill = useRef<THREE.Mesh>(null);
  const shown = useRef(pct);
  useFrame((_, dt) => {
    shown.current += (pct - shown.current) * Math.min(1, dt * 8);
    if (fill.current) {
      fill.current.scale.x = Math.max(0.001, shown.current);
      fill.current.position.x = (-(1 - shown.current) * width) / 2;
    }
  });
  const color = pct > 0.6 ? '#34d399' : pct > 0.3 ? '#fbbf24' : '#ef4444';
  return (
    <Billboard position={[0, y, z]}>
      <mesh>
        <planeGeometry args={[width + 0.06, 0.13]} />
        <meshBasicMaterial color="#000000" />
      </mesh>
      <mesh ref={fill} position={[0, 0, 0.001]}>
        <planeGeometry args={[width, 0.08]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </Billboard>
  );
}

interface Token3DProps {
  unit: CardInstance;
  card: Card;
  mine: boolean;
  ready: boolean;
  at: THREE.Vector3;
  dimmed: boolean;
  hovered: boolean;
  lunge: { seq: number; dir: THREE.Vector3 } | null;
  /** Held by the opponent right now: raised off the table */
  lifted?: boolean;
  /** Your unit has nothing left to do this turn: drawn dull */
  spent?: boolean;
  /** Terrain perk active on its square */
  perk?: TerrainPerk | null;
  onHover: (h: boolean) => void;
  onPress?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: () => void;
}

function Token3D({ unit, card, mine, ready, at, dimmed, hovered, lunge, lifted, spent, perk, onHover, onPress, onClick }: Token3DProps) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const flash = useRef<THREE.MeshBasicMaterial>(null);
  const stats = card.unit!;
  const top = useMemo(() => artTexture(card.art, TINT[card.colors[0] ?? 'W']), [card]);

  // Damage: shake + red flash + floating number scaled by the damage
  const prevHp = useRef(unit.hp);
  const [hits, setHits] = useState<{ id: number; amount: number }[]>([]);
  const shakeUntil = useRef(0);
  const shakeAmp = useRef(0);
  useEffect(() => {
    const dmg = prevHp.current - unit.hp;
    prevHp.current = unit.hp;
    if (dmg > 0) {
      const id = Date.now() + Math.random();
      setHits((h) => [...h, { id, amount: dmg }]);
      shakeUntil.current = performance.now() + 420;
      shakeAmp.current = Math.min(0.06 + dmg * 0.015, 0.2);
      if (flash.current) flash.current.opacity = 0.85;
      setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 1500);
    }
  }, [unit.hp]);

  const lungeStart = useRef(0);
  useEffect(() => {
    if (lunge) lungeStart.current = performance.now();
  }, [lunge?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = useRef(true);
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (first.current) {
      g.position.copy(at);
      g.scale.setScalar(0.01);
      first.current = false;
    }
    g.position.lerp(at, Math.min(1, dt * 9));
    const s = g.scale.x + (1 - g.scale.x) * Math.min(1, dt * 10);
    g.scale.setScalar(s);
    const now = performance.now();
    if (body.current) {
      const shaking = now < shakeUntil.current ? Math.sin(now / 18) * shakeAmp.current * ((shakeUntil.current - now) / 420) : 0;
      let lx = 0;
      let lz = 0;
      const lt = (now - lungeStart.current) / 320;
      if (lunge && lt < 1) {
        const k = Math.sin(lt * Math.PI) * 0.45;
        lx = lunge.dir.x * k;
        lz = lunge.dir.z * k;
      }
      body.current.position.set(shaking + lx, lifted ? 0.42 + Math.sin(now / 160) * 0.04 : hovered || ready ? 0.04 : 0, lz);
    }
    if (flash.current && flash.current.opacity > 0) flash.current.opacity = Math.max(0, flash.current.opacity - dt * 2);
  });

  return (
    <group ref={group}>
      <group
        ref={body}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(true);
        }}
        onPointerOut={() => onHover(false)}
        onPointerDown={onPress}
        onClick={(e) => {
          e.stopPropagation();
          onClick?.();
        }}
      >
        {/* Owner base plate */}
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.36, 0.44, 40]} />
          <meshBasicMaterial color={mine ? '#10b981' : '#ef4444'} transparent opacity={0.55} />
        </mesh>
        {/* Token: black rim, art on top */}
        <mesh position={[0, 0.13, 0]} castShadow>
          <cylinderGeometry args={[0.4, 0.42, 0.24, 40]} />
          <meshStandardMaterial attach="material-0" color="#050505" roughness={0.4} metalness={0.3} transparent opacity={dimmed ? 0.35 : 1} />
          <meshStandardMaterial attach="material-1" color="#050505" transparent opacity={dimmed ? 0.35 : 1} />
          <meshStandardMaterial attach="material-2" color="#050505" />
        </mesh>
        {/* Art on a flat disc facing up, oriented so the picture reads upright from the camera.
            (The cylinder's own cap UVs are radial and would show the art rotated.) */}
        <mesh position={[0, 0.252, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.39, 40]} />
          <meshStandardMaterial map={top} color={spent ? '#a6a6a6' : '#ffffff'} roughness={0.6} transparent opacity={dimmed ? 0.35 : spent ? 0.9 : 1} />
        </mesh>
        {/* Bright rim when it can act this turn, black otherwise */}
        <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.4, 0.025, 10, 48]} />
          <meshStandardMaterial color={ready ? '#fef3c7' : '#000000'} emissive={ready ? '#fde68a' : '#000000'} emissiveIntensity={ready ? 1.4 : 0} />
        </mesh>
        {/* Hit flash */}
        <mesh position={[0, 0.26, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.4, 32]} />
          <meshBasicMaterial ref={flash} color="#ef4444" transparent opacity={0} depthWrite={false} />
        </mesh>
        {/* HP bar at the bottom (front edge), numbers on top */}
        <HpBar3D hp={unit.hp} max={stats.hp} y={0.08} z={0.5} />
        {reachBadge(stats, perk === 'range' && stats.range > 1 ? 1 : 0) && (
          <Html position={[-0.6, 0.2, 0.2]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
            <span className="whitespace-nowrap rounded bg-sky-900/90 px-1 text-[10px] font-bold text-sky-100">{reachBadge(stats, perk === 'range' && stats.range > 1 ? 1 : 0)}</span>
          </Html>
        )}
        {perk && stats.terrain && (
          <Html position={[-0.62, 0.3, -0.25]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
            <span className="rounded bg-black/80 px-0.5 text-[10px] ring-1 ring-lime-400/60">{TERRAIN_META[stats.terrain.type].icon}</span>
          </Html>
        )}
        {/* Shield bubble */}
        {unit.shielded && <ShieldBubble />}
        {unit.summoningSick && (
          <Html position={[0.6, 0.2, 0.2]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
            <span className="text-xs">💤</span>
          </Html>
        )}
        {/* Attack and HP numbers on top of the token */}
        <Html position={[-0.3, 0.62, 0]} center zIndexRange={[12, 2]} style={{ pointerEvents: 'none' }}>
          <span
            className={`whitespace-nowrap rounded px-1 text-[10px] font-bold tabular-nums ring-1 ${
              unit.bonusDice.length || perk === 'attack' ? 'bg-amber-900/95 text-amber-100 ring-amber-400/70' : 'bg-red-950/95 text-red-100 ring-red-500/60'
            }`}
          >
            ⚔{attackLabel(stats.attack, perk === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice)}
          </span>
        </Html>
        <Html position={[0.3, 0.62, 0]} center zIndexRange={[12, 2]} style={{ pointerEvents: 'none' }}>
          <span
            className={`whitespace-nowrap rounded px-1 text-[10px] font-bold tabular-nums ring-1 ${
              unit.hp <= stats.hp / 3 ? 'bg-red-900/95 text-red-100 ring-red-400/70' : 'bg-emerald-950/95 text-emerald-100 ring-emerald-500/60'
            }`}
          >
            ♥{unit.hp}
          </span>
        </Html>
      </group>
      {hits.map((h) => (
        <Html key={h.id} position={[0, 0.9, 0]} center zIndexRange={[60, 50]} style={{ pointerEvents: 'none' }}>
          <DamageNumber amount={h.amount} />
        </Html>
      ))}
      {hovered && (
        <Html position={[0.55, 0.3, 0]} zIndexRange={[70, 60]} style={{ pointerEvents: 'none' }}>
          {/* Beside the token (vertically centred) so it never runs off the top of the canvas */}
          <div className="-translate-y-1/2 pl-2">
            <UnitTooltip unit={unit} card={card} mine={mine} below={false} position="relative" perk={perk} />
          </div>
        </Html>
      )}
    </group>
  );
}

function DamageNumber({ amount, lethal }: { amount: number; lethal?: boolean }) {
  const big = Math.min(amount, 12);
  return (
    <motion.span
      className={`block whitespace-nowrap font-display font-extrabold drop-shadow-[0_2px_4px_rgb(0_0_0/0.95)] ${lethal || big >= 7 ? 'text-amber-300' : big >= 4 ? 'text-orange-400' : 'text-red-400'}`}
      style={{ fontSize: `${1.3 + big * 0.12}rem` }}
      initial={{ opacity: 0, scale: 0.4, y: 0 }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.5 + big * 0.1, 1.1, 1], y: [0, -14 - big * 2, -28 - big * 3, -44 - big * 4] }}
      transition={{ duration: 1.3, times: [0, 0.15, 0.6, 1] }}
    >
      -{amount}
    </motion.span>
  );
}

function GhostToken({ card, at, attack }: { card: Card; at: THREE.Vector3; attack: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const top = useMemo(() => artTexture(card.art, TINT[card.colors[0] ?? 'W']), [card]);
  const first = useRef(true);
  useFrame(({ clock }, dt) => {
    if (!ref.current) return;
    const target = at.clone().setY(attack ? 0.55 : 0.12 + Math.sin(clock.elapsedTime * 5) * 0.04);
    if (first.current) {
      ref.current.position.copy(target);
      first.current = false;
    }
    ref.current.position.lerp(target, Math.min(1, dt * 16));
  });
  return (
    <group ref={ref}>
      <mesh>
        <cylinderGeometry args={[0.4, 0.42, 0.24, 40]} />
        <meshStandardMaterial attach="material-0" color="#fef3c7" emissive="#fde68a" emissiveIntensity={0.6} transparent opacity={0.45} />
        <meshStandardMaterial attach="material-1" color="#000" transparent opacity={0.3} />
        <meshStandardMaterial attach="material-2" color="#000" transparent opacity={0.3} />
      </mesh>
      <mesh position={[0, 0.122, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.39, 40]} />
        <meshStandardMaterial map={top} transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------------------------------------- nexus

function Nexus3D({ at, hp, mine, destroyed }: { at: THREE.Vector3; hp: number; mine: boolean; destroyed: boolean }) {
  const crystal = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const prev = useRef(hp);
  const [hits, setHits] = useState<{ id: number; amount: number }[]>([]);
  const shakeUntil = useRef(0);
  useEffect(() => {
    const dmg = prev.current - hp;
    prev.current = hp;
    if (dmg > 0) {
      const id = Date.now() + Math.random();
      setHits((h) => [...h, { id, amount: dmg }]);
      shakeUntil.current = performance.now() + 450;
      if (mat.current) mat.current.emissiveIntensity = 3;
      setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 1500);
    }
  }, [hp]);
  useFrame(({ clock }, dt) => {
    if (!crystal.current || !mat.current) return;
    const now = performance.now();
    const shake = now < shakeUntil.current ? Math.sin(now / 16) * 0.08 : 0;
    crystal.current.rotation.y = clock.elapsedTime * 0.8;
    crystal.current.position.set(shake, 0.75 + Math.sin(clock.elapsedTime * 2) * 0.06, 0);
    mat.current.emissiveIntensity += (0.7 - mat.current.emissiveIntensity) * Math.min(1, dt * 3);
  });
  const color = mine ? '#a78bfa' : '#f472b6';
  return (
    <group position={at}>
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.46, 0.5, 0.12, 6]} />
        <meshStandardMaterial color="#111" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.125, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.47, 6]} />
        <meshBasicMaterial color={mine ? '#10b981' : '#ef4444'} />
      </mesh>
      {!destroyed && (
        <mesh ref={crystal} castShadow>
          <octahedronGeometry args={[0.36]} />
          <meshStandardMaterial ref={mat} color={color} emissive={color} emissiveIntensity={0.7} roughness={0.15} metalness={0.2} transparent opacity={0.92} />
        </mesh>
      )}
      <pointLight position={[0, 0.9, 0]} intensity={destroyed ? 0 : 3} color={color} distance={3} />
      <HpBar3D hp={hp} max={NEXUS_MAX} y={1.35} width={0.9} />
      <Html position={[0, 1.6, 0]} center zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
        <span className="whitespace-nowrap rounded bg-black/85 px-1.5 text-xs font-bold tabular-nums text-neutral-100">🔮 {hp}</span>
      </Html>
      {hits.map((h) => (
        <Html key={h.id} position={[0, 1.2, 0]} center zIndexRange={[60, 50]} style={{ pointerEvents: 'none' }}>
          <DamageNumber amount={h.amount} />
        </Html>
      ))}
      {destroyed && <Explosion3D color={color} big label="NEXUS DESTROYED" />}
    </group>
  );
}

// ------------------------------------------------------------------------------------------- effects

/** Shards flying out with gravity, a flash light and an expanding ring. */
function Explosion3D({ color, big, label, lethal }: { color: string; big?: boolean; label: string; lethal?: number | null }) {
  const count = big ? 26 : 14;
  const shards = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        v: new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 2).multiplyScalar(big ? 3.2 : 2.2),
        r: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        s: (big ? 0.1 : 0.07) + Math.random() * 0.08,
      })),
    [count, big],
  );
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const ring = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const t0 = useRef<number | null>(null);
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime;
    const t = clock.elapsedTime - t0.current;
    shards.forEach((sh, i) => {
      const m = refs.current[i];
      if (!m) return;
      m.position.set(sh.v.x * t, 0.4 + sh.v.y * t - 4.9 * t * t, sh.v.z * t);
      if (m.position.y < 0.02) m.position.y = 0.02;
      m.rotation.set(sh.r.x * t, sh.r.y * t, sh.r.z * t);
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.max(0, 1 - t / 1.4);
    });
    if (ring.current) {
      ring.current.scale.setScalar(1 + t * (big ? 9 : 5));
      (ring.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - t * 1.3);
    }
    if (light.current) light.current.intensity = Math.max(0, (big ? 60 : 20) * (1 - t * 2.2));
  });
  return (
    <group>
      <pointLight ref={light} position={[0, 0.8, 0]} color={color} distance={big ? 14 : 6} />
      <mesh ref={ring} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.4, 48]} />
        <meshBasicMaterial color={color} transparent depthWrite={false} />
      </mesh>
      {shards.map((sh, i) => (
        <mesh key={i} ref={(m) => void (refs.current[i] = m)} castShadow>
          <tetrahedronGeometry args={[sh.s]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} transparent />
        </mesh>
      ))}
      <Html position={[0, 1.1, 0]} center zIndexRange={[80, 70]} style={{ pointerEvents: 'none' }}>
        <div className="flex flex-col items-center">
          {lethal != null && <DamageNumber amount={lethal} lethal />}
          <motion.span
            className={`whitespace-nowrap rounded-md border-2 bg-black/90 px-2 py-0.5 font-display font-extrabold tracking-widest ${big ? 'border-violet-400 text-lg text-violet-200' : 'border-red-500 text-xs text-red-400'}`}
            initial={{ scale: 2.6, opacity: 0, rotate: -12 }}
            animate={{ scale: 1, opacity: big ? 1 : [0, 1, 1, 0], rotate: -8 }}
            transition={big ? { delay: 0.3, type: 'spring', stiffness: 260, damping: 14 } : { duration: 1.3, delay: 0.1, times: [0, 0.2, 0.85, 1] }}
          >
            {label}
          </motion.span>
        </div>
      </Html>
    </group>
  );
}

function DeathFx3D({ card, at, lethal, onDone }: { card: Card; at: THREE.Vector3; lethal: number | null; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 1600);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group position={at}>
      <Explosion3D color={TINT[card.colors[0] ?? 'W'] === '#78716c' ? '#e7e5e4' : '#f87171'} label="DESTROYED" lethal={lethal} />
    </group>
  );
}

export type { DiceRoll };

/**
 * Curved arrow on the table (like the curved arrows of the 2D board): a bezier bent sideways and slightly up,
 * an arrowhead on the target and, optionally, a pulsing ring around the target square.
 */
function ArcArrow3D({ from, to, color, width = 4, ring = false, dashed = false }: { from: THREE.Vector3; to: THREE.Vector3; color: string; width?: number; ring?: boolean; dashed?: boolean }) {
  const { points, tip, dir } = useMemo(() => {
    const a = from.clone().setY(0.45);
    const b = to.clone().setY(0.4);
    // Bend sideways (perpendicular on the table) and a little upward, so the curve reads from the camera above
    const d = a.distanceTo(b);
    const side = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(Math.min(1.4, 0.25 + d * 0.28));
    const mid = a.clone().lerp(b, 0.5).add(side).setY(0.45 + Math.min(0.9, 0.2 + d * 0.15));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(32);
    const end = pts[pts.length - 1];
    const before = pts[pts.length - 3];
    return { points: pts.slice(0, -2), tip: end, dir: end.clone().sub(before).normalize() };
  }, [from.x, from.z, to.x, to.z]); // eslint-disable-line react-hooks/exhaustive-deps
  const ringRef = useRef<THREE.Mesh>(null);
  const cone = useRef<THREE.Mesh>(null);
  useEffect(() => {
    cone.current?.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }, [dir]);
  useFrame(({ clock }) => {
    if (ringRef.current) ringRef.current.scale.setScalar(1 + 0.15 * Math.sin(clock.getElapsedTime() * 8));
  });
  return (
    <group>
      <Line points={points} color={color} lineWidth={width} transparent opacity={0.92} dashed={dashed} dashSize={0.2} gapSize={0.1} />
      <mesh ref={cone} position={tip}>
        <coneGeometry args={[0.15, 0.34, 16]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {ring && (
        <mesh ref={ringRef} position={[to.x, 0.02, to.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.36, 0.46, 40]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}
