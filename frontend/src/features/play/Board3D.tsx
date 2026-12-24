import { Environment, Lightformer, Line } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Card, CardInstance, Square } from '../../shared/api/types';
import { key, terrainAt } from '../../shared/game/board';
import { squareOf, unitLook, useBoardInput, type ArrowTone, type BoardProps, type Glow } from './boardInput';
import { ArcArrow3D, DeathFx3D } from './board3d/effects';
import { setHtmlLayer } from './board3d/Html';
import { squareTexture } from './board3d/materials';
import { Nexus3D } from './board3d/Nexus3D';
import { FRAME_TOP, FRAME_WIDTH, TableFrame } from './board3d/TableFrame';
import { ELEVATION, halfOf, markHeight, Terrain3D } from './board3d/Terrain3D';
import { GhostToken, Token3D } from './board3d/Token3D';
import { squareLocator } from './fx/spot';
import { BoardTips, boardPicker } from './TacticsBoard';

const GO = '#5df0a6';
const HIT = '#ff4a3a';
/** Colour and strength of each kind of highlight */
const GLOW: Record<Exclude<Glow, null>, [string, number]> = { ally: [GO, 0.6], 'ally-over': [GO, 1], foe: [HIT, 0.65], 'foe-over': [HIT, 1], range: [HIT, 0.4], held: ['#ffab4a', 0.8] };
const ARROW: Record<ArrowTone, string> = { attack: '#ff5d55', move: '#6ff0b0', idle: '#ecc877', held: '#ffb05a' };

interface Picker {
  /** Screen point -> world point on the table plane (y = 0) */
  world: (px: number, py: number) => THREE.Vector3 | null;
  /** World point -> screen point (client pixels) */
  screen: (w: THREE.Vector3) => { x: number; y: number };
}

/**
 * Tactics board rendered with three.js (react-three-fiber). Same rules and callbacks as the 2D board:
 * drag your token to move (green) or attack (red), click any token for its card, drop hand cards on the lit squares.
 */
export default function Board3D(props: BoardProps) {
  const { game, cards, aim, strike, foeGrab, onInspect } = props;
  const size = game.size;
  const half = halfOf(size);
  const me = game.you;
  const foe = game.opponent;
  const flip = me.homeRow === 0;
  const toWorld = (s: Square, height = ELEVATION[terrainAt(game.terrain, s)]) => new THREE.Vector3((flip ? size - 1 - s.x : s.x) - half, height, (flip ? size - 1 - s.y : s.y) - half);

  const picker = useRef<Picker | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  /** The square under a screen point */
  const pick = (px: number, py: number): string | null => {
    const p = picker.current?.world(px, py);
    if (!p) return null;
    const col = Math.round(p.x + half);
    const row = Math.round(p.z + half);
    if (col < 0 || row < 0 || col >= size || row >= size) return null;
    return key({ x: flip ? size - 1 - col : col, y: flip ? size - 1 - row : row });
  };
  // Hand cards dragged from the DOM, tooltips and 2D effects find the squares through these while the 3D board is mounted.
  useEffect(() => {
    boardPicker.current = pick;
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

  const input = useBoardInput(props, pick);
  const { drag, dragUnit, myUnits, foeUnits } = input;

  // Hovered unit's movement range: dashed outline along the region's border
  const { hoverMove } = input;
  const moveOutline = useMemo(() => {
    const segs: [THREE.Vector3, THREE.Vector3][] = [];
    for (const [k, e] of hoverMove ?? []) {
      const s = squareOf(k);
      const c = toWorld(s, Math.max(0.02, markHeight(terrainAt(game.terrain, s))) + 0.07);
      // World corners of the square; which world side a square edge maps to depends on the flip
      const f = flip ? -0.5 : 0.5;
      const corner = (x: number, z: number) => new THREE.Vector3(c.x + x * f, c.y, c.z + z * f);
      if (e.n) segs.push([corner(-1, -1), corner(1, -1)]);
      if (e.s) segs.push([corner(-1, 1), corner(1, 1)]);
      if (e.w) segs.push([corner(-1, -1), corner(-1, 1)]);
      if (e.e) segs.push([corner(1, -1), corner(1, 1)]);
    }
    return segs;
  }, [hoverMove]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- deaths (units that just left the board)
  const prevUnits = useRef<Map<string, CardInstance>>(new Map());
  const [dying, setDying] = useState<{ id: string; card: Card; at: THREE.Vector3; lethal: number | null }[]>([]);
  useEffect(() => {
    const now = new Map([...myUnits, ...foeUnits].map((u) => [u.iid, u]));
    const gone = [...prevUnits.current.values()].filter((u) => !now.has(u.iid) && u.pos);
    if (gone.length) {
      const roll = game.lastRoll;
      setDying((d) => [
        ...d,
        ...gone.map((u) => ({
          id: `${u.iid}-${game.version}`,
          card: cards[u.code],
          at: toWorld(u.pos!),
          lethal: (roll?.kind === 'attack' || roll?.kind === 'spell') && roll.target && key(roll.target) === key(u.pos!) ? roll.total : null,
        })),
      ]);
    }
    prevUnits.current = now;
  }, [game.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const lunge = (u: CardInstance) => (strike?.swing && strike.iid === u.iid && u.pos ? { seq: strike.seq, dir: toWorld(strike.target).sub(toWorld(u.pos)).normalize() } : null);
  const pointer = drag?.moved && !drag.over ? picker.current?.world(drag.px, drag.py) : null;
  const ghost = drag?.moved && drag.over && dragUnit && drag.order !== 'ability' ? { card: cards[dragUnit.code], at: toWorld(squareOf(drag.over)), attack: input.hostile } : aim?.over && aim.card.unit ? { card: aim.card, at: toWorld(squareOf(aim.over)), attack: false } : null;

  return (
    <div className="relative h-full w-full">
      <div
        ref={(el) => {
          layer.current = el;
          setHtmlLayer(el);
        }}
        className="pointer-events-none absolute inset-0 z-10 overflow-visible"
      />
      <Canvas shadows="soft" dpr={[1, 2]} camera={{ fov: 36, position: [0, 11, 9.5] }} gl={{ antialias: true, alpha: true }} onPointerMissed={() => input.setHover(null)}>
        <CameraRig picker={picker} layer={layer} boardSize={size} />
        <hemisphereLight args={['#bcd4ff', '#3a2a1c', 0.7]} />
        <directionalLight position={[-5, 11, 4]} intensity={2.6} color="#ffeccc" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}>
          <orthographicCamera attach="shadow-camera" args={[-half - 3, half + 3, half + 3, -half - 3, 1, 30]} />
        </directionalLight>
        <directionalLight position={[6, 5, -8]} intensity={0.9} color="#7fa8ff" />
        {/* Reflections for the metals, built in place (no HDR download) */}
        <Environment resolution={64} frames={1}>
          <Lightformer intensity={3} position={[0, 6, -4]} scale={[10, 3, 1]} color="#fff1d6" />
          <Lightformer intensity={2} position={[-6, 3, 3]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} color="#8fc4ff" />
          <Lightformer intensity={1.5} position={[6, 3, 3]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} color="#ffb48a" />
        </Environment>

        <TableFrame size={size} />
        <Terrain3D
          map={game.terrain}
          flip={flip}
          size={size}
          toSquare={(col, row) => ({ x: flip ? size - 1 - col : col, y: flip ? size - 1 - row : row })}
          onEnter={(s) => input.enterCell(key(s))}
          onLeave={(s) => input.leaveCell(key(s))}
        />
        {input.squares.map((s) => {
          const glow = input.glowOf(key(s));
          const walk = !glow && hoverMove?.has(key(s));
          if (!glow && !walk) return null;
          const at = toWorld(s, markHeight(terrainAt(game.terrain, s)));
          const [color, opacity] = glow ? GLOW[glow] : (['#fff3d0', 0.3] as const);
          return (
            <mesh key={key(s)} position={[at.x, at.y + 0.05, at.z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
              <planeGeometry args={[0.97, 0.97]} />
              <meshBasicMaterial map={squareTexture} color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
            </mesh>
          );
        })}
        {/* Light dashes over a dark line, so the outline reads on any terrain */}
        {moveOutline.map(([a, b], i) => (
          <group key={i}>
            <Line points={[a, b]} color="#0a0d18" lineWidth={6} transparent opacity={0.8} />
            <Line points={[a.clone().setY(a.y + 0.005), b.clone().setY(b.y + 0.005)]} color="#fff3d0" lineWidth={3} dashed dashSize={0.12} gapSize={0.08} />
          </group>
        ))}

        <Nexus3D at={toWorld(me.nexus)} hp={me.life} mine destroyed={game.status === 'finished' && me.life <= 0} />
        <Nexus3D at={toWorld(foe.nexus)} hp={foe.life} mine={false} destroyed={game.status === 'finished' && foe.life <= 0} />

        {[...myUnits.map((u) => [u, true] as const), ...foeUnits.map((u) => [u, false] as const)].map(([u, mine]) => {
          const look = unitLook(props, u, mine);
          return (
            <Token3D
              key={u.iid}
              unit={u}
              card={cards[u.code]}
              mine={mine}
              ready={look.ready}
              moves={look.moves}
              spent={look.spent}
              declared={look.declared}
              at={toWorld(u.pos!)}
              dimmed={drag?.iid === u.iid && drag.moved && !drag.order}
              lunge={lunge(u)}
              lifted={!mine && foeGrab?.iid === u.iid}
              hovered={input.hover === u.iid && !drag}
              onHover={(h) => input.setHover((cur) => (h ? u.iid : cur === u.iid ? null : cur))}
              onPress={
                look.canDrag
                  ? (e) => {
                      if (e.nativeEvent.button !== 0) return;
                      e.stopPropagation();
                      input.startDrag(u, e.nativeEvent.clientX, e.nativeEvent.clientY);
                    }
                  : undefined
              }
              onClick={look.canDrag ? undefined : () => onInspect(u, mine)}
            />
          );
        })}

        {ghost && <GhostToken card={ghost.card} at={ghost.at} attack={ghost.attack} />}
        {input.arrows.map((a) => {
          const to = a.to === 'pointer' ? pointer : toWorld(a.to);
          return to && <ArcArrow3D key={a.id} from={toWorld(a.from)} to={to} color={ARROW[a.tone]} dashed={a.tone === 'idle' || a.tone === 'held'} ring={a.id.startsWith('attack')} />;
        })}

        {dying.map((d) => (
          <DeathFx3D key={d.id} card={d.card} at={d.at} lethal={d.lethal} onDone={() => setDying((list) => list.filter((x) => x.id !== d.id))} />
        ))}
      </Canvas>
      <BoardTips input={input} game={game} cards={cards} />
    </div>
  );
}

/**
 * Puts the camera as close as it can be with the whole table (frame, gems and the far Nexus) on screen, whatever the
 * shape of the window, and returns the z it looks at. Tall windows look from higher up: the squares get taller.
 */
function frameTable(camera: THREE.PerspectiveCamera, aspect: number, boardSize: number): number {
  const reach = boardSize / 2 + FRAME_WIDTH + 0.05;
  const points = [-1, 1].flatMap((x) => [
    new THREE.Vector3(x * reach, FRAME_TOP, -reach),
    new THREE.Vector3(x * reach, FRAME_TOP, reach),
    new THREE.Vector3(x * reach, -0.6, reach),
  ]);
  points.push(new THREE.Vector3(0, 1.5, -halfOf(boardSize)));
  const pitch = THREE.MathUtils.degToRad(aspect < 1 ? 64 : 55);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const bounds = (d: number, z: number) => {
    camera.position.set(0, Math.sin(pitch) * d, z + Math.cos(pitch) * d);
    camera.lookAt(0, 0, z);
    camera.updateMatrixWorld();
    const seen = points.map((p) => p.clone().project(camera));
    return { x: Math.max(...seen.map((p) => Math.abs(p.x))), top: Math.max(...seen.map((p) => p.y)), bottom: -Math.min(...seen.map((p) => p.y)) };
  };
  let [near, far, z] = [boardSize, boardSize * 8, 0];
  for (let i = 0; i < 18; i++) {
    const d = (near + far) / 2;
    // Same margin above and below
    let [a, b] = [-boardSize / 2, boardSize / 2];
    for (let k = 0; k < 14; k++) {
      z = (a + b) / 2;
      const { top, bottom } = bounds(d, z);
      if (bottom > top) a = z;
      else b = z;
    }
    const { x, top, bottom } = bounds(d, z);
    if (Math.max(x, top, bottom) > 0.985) near = d;
    else far = d;
  }
  bounds(far, z);
  return z;
}

function CameraRig({ picker, layer, boardSize }: { picker: React.RefObject<Picker | null>; layer: React.RefObject<HTMLDivElement | null>; boardSize: number }) {
  const { camera, size, gl } = useThree();
  const home = useRef(new THREE.Vector3());
  /** Point of the table (z) the camera looks at */
  const aim = useRef(0);
  const intro = useRef<number | null>(null);
  const landed = useRef(false);
  useEffect(() => {
    aim.current = frameTable(camera as THREE.PerspectiveCamera, size.width / Math.max(1, size.height), boardSize);
    home.current.copy(camera.position);
    // Width of a square in the middle of the table, for the labels
    const px = (x: number) => (new THREE.Vector3(x, 0, 0).project(camera).x / 2) * size.width;
    layer.current?.style.setProperty('--cell', `${(px(1) - px(0)).toFixed(1)}px`);
  }, [camera, size, boardSize, layer]);
  // Opening shot: a short sweep down to the table
  useFrame(({ clock }) => {
    if (landed.current) return;
    if (intro.current === null) intro.current = clock.elapsedTime;
    const t = (clock.elapsedTime - intro.current) / 1.5;
    landed.current = t >= 1;
    const k = (1 - Math.min(1, t)) ** 3;
    camera.position.copy(home.current).add(new THREE.Vector3(k * 5, k * 4, k * 5));
    camera.lookAt(0, 0, aim.current);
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
