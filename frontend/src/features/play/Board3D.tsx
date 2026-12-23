import { Environment, Lightformer, Line } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Card, CardInstance, GameView, Square } from '../../shared/api/types';
import { inAttackRange, isDeploySquare, key, moveRegion, outlineEdges, perkOf, reachOf, reachable, SIZE, terrainAt, type BoardPiece, type UnitActions, type UnitOrder } from '../../shared/game/board';
import { ArcArrow3D, DeathFx3D } from './board3d/effects';
import { Html, setHtmlLayer } from './board3d/Html';
import { squareTexture } from './board3d/materials';
import { Nexus3D } from './board3d/Nexus3D';
import { ELEVATION, HALF, TableFrame, Terrain3D } from './board3d/Terrain3D';
import { GhostToken, Token3D } from './board3d/Token3D';
import { squareLocator } from './fx/BattleFx';
import { ALL_SQUARES, boardPicker, type FoeArrow, type SpellAim } from './TacticsBoard';
import { SQUARE_TIP_DELAY_MS, SquareTooltip } from './tooltips';
import type { FoeGrab } from './useGame';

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
  /** Dice are rolling or a blow is landing: no tooltips in the way */
  busy?: boolean;
}

const DRAG_THRESHOLD = 6;

interface Picker {
  /** Screen point -> world point on the table plane (y = 0) */
  world: (px: number, py: number) => THREE.Vector3 | null;
  /** World point -> screen point (client pixels) */
  screen: (w: THREE.Vector3) => { x: number; y: number };
}

export default function Board3D(props: Props) {
  const { game, cards, myAction, deployHint, deployPreview, onMove, onAttack, onInspect, order, onOrderEnd, foeArrow, onGrab, foeGrab, unitActions, spellAim, busy } = props;
  const me = game.you;
  const foe = game.opponent;
  const flip = me.homeRow === 0;
  const toWorld = (s: Square) => {
    const col = flip ? SIZE - 1 - s.x : s.x;
    const row = flip ? SIZE - 1 - s.y : s.y;
    return new THREE.Vector3(col - HALF, ELEVATION[terrainAt(game.terrain, s)], row - HALF);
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
      const d = toWorld({ x, y }).setY(0).distanceTo(p);
      if (!best || d < best.d) best = { k, d };
    }
    if (best && maxCells !== undefined && best.d > maxCells) return null;
    return best?.k ?? null;
  };
  // Hand cards dragged from the DOM snap through this picker while the 3D board is mounted.
  useEffect(() => {
    boardPicker.current = snap;
    squareLocator.current = (sq) => {
      const at = toWorld(sq);
      const c = picker.current?.screen(at) ?? { x: 0, y: 0 };
      const side = picker.current?.screen(at.clone().setX(at.x + 1)) ?? c;
      return { ...c, size: Math.hypot(side.x - c.x, side.y - c.y) };
    };
    // Dev-only hook so smoke tests can find squares on the canvas.
    if (import.meta.env.DEV) (window as unknown as { __board3d?: unknown }).__board3d = { cell: (x: number, y: number) => picker.current?.screen(toWorld({ x, y })) };
    return () => {
      boardPicker.current = null;
      squareLocator.current = null;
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
    cellTimer.current = setTimeout(() => setCellTip(k), SQUARE_TIP_DELAY_MS);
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
    for (const [k, e] of outlineEdges(moveRegion(game, cards, hoverUnit))) {
      const [x, z] = k.split(',').map(Number);
      const c = toWorld({ x, y: z });
      const y = c.y + 0.07;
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
  /** Highlight over a square: colour and strength, or nothing */
  const highlight = (s: Square): [string, number] | null => {
    const k = key(s);
    const GO = '#5df0a6';
    const HIT = '#ff4a3a';
    if (spellAim?.keys.has(k)) return [spellAim.hostile ? HIT : GO, spellAim.over === k ? 1 : 0.6];
    if (drag?.moved) {
      if (targets.has(k)) return [HIT, drag.over === k ? 1 : 0.65];
      if (reach.has(k)) return [GO, drag.over === k ? 1 : 0.5];
      if (dragRange.has(k)) return [HIT, 0.28];
    }
    if (deployHint && isDeploySquare(me.homeRow, s) && !occupied.has(k)) return [GO, deployPreview?.key === k ? 1 : 0.5];
    if (foeGrab?.over && key(foeGrab.over) === k && foeUnits.some((u) => u.iid === foeGrab.iid)) return ['#ffab4a', 0.8];
    if (!spellAim && hoverUnit && inAttackRange(hoverUnit.pos!, s, reachOf(game, cards[hoverUnit.code], hoverUnit))) return [HIT, 0.4];
    return null;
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
      <Canvas shadows="soft" dpr={[1, 2]} camera={{ fov: 36, position: [0, 11, 9.5] }} gl={{ antialias: true, alpha: true }} onPointerMissed={() => setHover(null)}>
        <CameraRig picker={picker} />
        <hemisphereLight args={['#bcd4ff', '#3a2a1c', 0.7]} />
        <directionalLight position={[-5, 11, 4]} intensity={2.6} color="#ffeccc" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
          <orthographicCamera attach="shadow-camera" args={[-7, 7, 7, -7, 1, 26]} />
        </directionalLight>
        <directionalLight position={[6, 5, -8]} intensity={0.9} color="#7fa8ff" />
        {/* Reflections for the metals, built in place (no HDR download) */}
        <Environment resolution={64} frames={1}>
          <Lightformer intensity={3} position={[0, 6, -4]} scale={[10, 3, 1]} color="#fff1d6" />
          <Lightformer intensity={2} position={[-6, 3, 3]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} color="#8fc4ff" />
          <Lightformer intensity={1.5} position={[6, 3, 3]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} color="#ffb48a" />
        </Environment>

        <TableFrame />
        <Terrain3D map={game.terrain} flip={flip} toSquare={(col, row) => ({ x: flip ? SIZE - 1 - col : col, y: flip ? SIZE - 1 - row : row })} onEnter={(s) => enterCell(key(s))} onLeave={(s) => leaveCell(key(s))} />
        {ALL_SQUARES.map((k) => {
          const [x, y] = k.split(',').map(Number);
          const h = highlight({ x, y });
          if (!h) return null;
          const at = toWorld({ x, y });
          return (
            <mesh key={k} position={[at.x, at.y + 0.05, at.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
              <planeGeometry args={[0.97, 0.97]} />
              <meshBasicMaterial map={squareTexture} color={h[0]} transparent opacity={h[1]} depthWrite={false} toneMapped={false} />
            </mesh>
          );
        })}
        {moveOutline.map(([a, b], i) => (
          <Line key={i} points={[a, b]} color="#fff3d0" lineWidth={2.5} dashed dashSize={0.12} gapSize={0.08} transparent opacity={0.85} />
        ))}

        {cellTip && !drag && !spellAim && !deployHint && !hover && (() => {
          const [x, y] = cellTip.split(',').map(Number);
          const at = toWorld({ x, y });
          return (
            <Html position={[at.x + 0.5, at.y + 0.1, at.z]} zIndexRange={[70, 60]} style={{ pointerEvents: 'none' }}>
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
              hovered={hover === u.iid && !drag && !busy}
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
              color={targets.has(ghostKey) ? '#ff5d55' : '#6ff0b0'}
            />
          </>
        )}
        {/* Opponent is holding one of their units */}
        {(() => {
          const held = foeGrab ? foeUnits.find((u) => u.iid === foeGrab.iid) : undefined;
          if (!held || !foeGrab?.over) return null;
          return <ArcArrow3D from={toWorld(held.pos!)} to={toWorld(foeGrab.over)} color="#ffb05a" dashed />;
        })()}
        {/* Opponent attack being rolled */}
        {(() => {
          const attacker = foeArrow ? foeUnits.find((u) => u.iid === foeArrow.iid) : undefined;
          return attacker ? <ArcArrow3D key={foeArrow!.seq} from={toWorld(attacker.pos!)} to={toWorld(foeArrow!.target)} color="#ff5d55" ring /> : null;
        })()}
        {/* Dragging or aiming at no legal square yet: amber arc to the pointer */}
        {dragUnit && drag?.moved && !ghostKey && drag.aim && (
          <ArcArrow3D from={toWorld(dragUnit.pos!)} to={drag.aim} color="#ecc877" dashed />
        )}
        {deployPreview && <GhostToken card={deployPreview.card} at={toWorld({ x: Number(deployPreview.key.split(',')[0]), y: Number(deployPreview.key.split(',')[1]) })} attack={false} />}

        {dying.map((d) => (
          <DeathFx3D key={d.id} card={d.card} at={d.at} lethal={d.lethal} onDone={() => setDying((list) => list.filter((x) => x.id !== d.id))} />
        ))}
      </Canvas>
    </div>
  );
}

function CameraRig({ picker }: { picker: React.RefObject<Picker | null> }) {
  const { camera, size, gl } = useThree();
  const home = useRef(new THREE.Vector3());
  const intro = useRef<number | null>(null);
  const landed = useRef(false);
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const d = 14.6 * Math.max(1, 1.2 / aspect);
    home.current.set(0, d * 0.8, d * 0.58);
    camera.position.copy(home.current);
    camera.lookAt(0, 0, 0.25);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  // Opening shot: a short sweep down to the table
  useFrame(({ clock }) => {
    if (landed.current) return;
    if (intro.current === null) intro.current = clock.elapsedTime;
    const t = (clock.elapsedTime - intro.current) / 1.5;
    landed.current = t >= 1;
    const k = (1 - Math.min(1, t)) ** 3;
    camera.position.copy(home.current).add(new THREE.Vector3(k * 5, k * 4, k * 5));
    camera.lookAt(0, 0, 0.25);
  });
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
