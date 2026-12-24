import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Square, Terrain } from '../../../shared/api/types';
import { terrainAt, type TerrainMap } from '../../../shared/game/board';
import { uiArt } from '../../../shared/ui/art';
import { loadImage, mapPx, paintTerrain } from '../terrainPainter';

/** Distance from the centre of the table to the centre of the outer squares */
export const halfOf = (size: number) => (size - 1) / 2;
/** Height of the ground a unit stands on */
export const ELEVATION: Record<Terrain, number> = { plains: 0, forest: 0.02, sand: 0.05, river: -0.13, mountain: 0.2 };
const WATER_Y = -0.055;
/** Height at which marks (highlights, outlines) are drawn: over the water, not on the river bed */
export const markHeight = (t: Terrain) => (t === 'river' ? WATER_Y + 0.02 : ELEVATION[t]);

const noise = (x: number, y: number) => {
  const h = (a: number, b: number) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - xi);
  const v = f(y - yi);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
};

const ROUGHNESS: Record<Terrain, number> = { plains: 0.035, forest: 0.05, sand: 0.05, river: 0.02, mountain: 0.16 };

function useGrid(map: TerrainMap, flip: boolean, size: number) {
  const sig = JSON.stringify(map) + flip + size;
  return useMemo(
    () => Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => terrainAt(map, flip ? { x: size - 1 - col, y: size - 1 - row } : { x: col, y: row }))),
    [sig], // eslint-disable-line react-hooks/exhaustive-deps
  );
}

/** Ground height at board coordinates (0..size), blending with the neighbours near each square's border. */
function heightAt(grid: Terrain[][], u: number, v: number): number {
  const size = grid.length;
  const BLEND = 0.17;
  let sum = 0;
  let total = 0;
  let rough = 0;
  for (let row = Math.floor(v) - 1; row <= Math.floor(v) + 1; row++)
    for (let col = Math.floor(u) - 1; col <= Math.floor(u) + 1; col++) {
      const t = grid[Math.min(size - 1, Math.max(0, row))][Math.min(size - 1, Math.max(0, col))];
      const d = Math.hypot(Math.max(col - u, 0, u - col - 1), Math.max(row - v, 0, v - row - 1));
      const w = Math.max(0, 1 - d / BLEND) ** 2;
      sum += w * ELEVATION[t];
      rough += w * ROUGHNESS[t];
      total += w;
    }
  // Rough towards the borders, flat in the middle where the units stand
  const edge = Math.max(Math.abs((u % 1) - 0.5), Math.abs((v % 1) - 0.5)) * 2;
  return sum / total + (rough / total) * (noise(u * 5, v * 5) - 0.35) * edge * edge;
}

interface Props {
  map: TerrainMap;
  flip: boolean;
  size: number;
  toSquare: (col: number, row: number) => Square;
  onEnter: (s: Square) => void;
  onLeave: (s: Square) => void;
}

/** The battlefield: a sculpted, painted ground with water, trees and rocks. Rebuilt only when the map changes. */
export const Terrain3D = memo(
  function Terrain3D({ map, flip, size, toSquare, onEnter, onLeave }: Props) {
    const grid = useGrid(map, flip, size);
    const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);
    useEffect(() => {
      let live = true;
      void paintTerrain(map, flip, size).then(({ canvas }) => {
        if (!live) return;
        const ctx = canvas.getContext('2d')!;
        const px = mapPx(size);
        const cell = px / size;
        // Lit terrain needs only a light grid; deploy zones are tinted with each player's colour
        ctx.fillStyle = 'rgb(255 60 44 / 0.12)';
        ctx.fillRect(0, 0, px, cell * 2);
        ctx.fillStyle = 'rgb(60 170 255 / 0.12)';
        ctx.fillRect(0, px - cell * 2, px, cell * 2);
        ctx.strokeStyle = 'rgb(6 8 16 / 0.6)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 1; i < size; i++) {
          ctx.moveTo(i * cell, 0);
          ctx.lineTo(i * cell, px);
          ctx.moveTo(0, i * cell);
          ctx.lineTo(px, i * cell);
        }
        ctx.stroke();
        for (const [y, color] of [
          [cell * 2, '#ff6a5c'],
          [px - cell * 2, '#6ecbff'],
        ] as const) {
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.75;
          ctx.fillRect(0, y - 2.5, px, 5);
        }
        const t = new THREE.CanvasTexture(canvas);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        setTex(t);
      });
      return () => {
        live = false;
      };
    }, [map, flip, size]);
    useEffect(() => () => tex?.dispose(), [tex]);

    const ground = useMemo(() => {
      const n = size * 16;
      const g = new THREE.PlaneGeometry(size, size, n, n);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, heightAt(grid, Math.min(size - 1e-4, p.getX(i) + size / 2), Math.min(size - 1e-4, p.getZ(i) + size / 2)));
      g.computeVertexNormals();
      return g;
    }, [grid, size]);
    useEffect(() => () => ground.dispose(), [ground]);

    const hit = (e: ThreeEvent<PointerEvent>) => toSquare(Math.round(e.object.position.x + halfOf(size)), Math.round(e.object.position.z + halfOf(size)));
    return (
      <group>
        <mesh geometry={ground} receiveShadow>
          <meshStandardMaterial key={tex ? 'painted' : 'plain'} map={tex} color={tex ? '#d9d4cb' : '#3c4626'} bumpMap={tex} bumpScale={1.6} roughness={0.95} envMapIntensity={0.35} />
        </mesh>
        {grid.some((r) => r.includes('river')) && <Water size={size} />}
        <Trees grid={grid} />
        <Rocks grid={grid} />
        <Tufts grid={grid} />
        {/* Invisible pickers, one per square */}
        {Array.from({ length: size * size }, (_, i) => (
          <mesh
            key={i}
            position={[(i % size) - halfOf(size), 0.03, Math.floor(i / size) - halfOf(size)]}
            rotation={[-Math.PI / 2, 0, 0]}
            onPointerOver={(e) => {
              e.stopPropagation();
              onEnter(hit(e));
            }}
            onPointerOut={(e) => onLeave(hit(e))}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        ))}
      </group>
    );
  },
  (a, b) => a.flip === b.flip && a.size === b.size && JSON.stringify(a.map) === JSON.stringify(b.map),
);

/** One sheet of water under the whole board: it only shows where the river bed dips below it. */
function Water({ size }: { size: number }) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const second = useRef<THREE.Texture | null>(null);
  useEffect(() => {
    let live = true;
    void loadImage(uiArt('ter-river')).then((img) => {
      if (!live || !img) return;
      const make = (repeat: number) => {
        const t = new THREE.Texture(img);
        t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
        t.repeat.set(repeat, repeat);
        t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        return t;
      };
      second.current = make(1.7);
      setTex(make(1.15));
    });
    return () => {
      live = false;
    };
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    tex?.offset.set(t * 0.018, Math.sin(t * 0.25) * 0.02);
    second.current?.offset.set(-t * 0.026, t * 0.008);
  });
  if (!tex) return null;
  return (
    <group>
      <mesh position={[0, WATER_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshPhysicalMaterial map={tex} color="#3a9dba" roughness={0.32} metalness={0} transparent opacity={0.92} envMapIntensity={0.5} />
      </mesh>
      <mesh position={[0, WATER_Y + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={second.current} transparent opacity={0.1} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

interface Item {
  p: [number, number, number];
  s: [number, number, number];
  r: number;
  c: string;
}

function Instances({ geometry, items, children }: { geometry: THREE.BufferGeometry; items: Item[]; children: React.ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.scale.set(...it.s);
      o.rotation.set(0, it.r, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, col.set(it.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh key={items.length} ref={ref} args={[geometry, undefined, items.length]} castShadow receiveShadow raycast={() => null}>
      {children}
    </instancedMesh>
  );
}

/** Calls `make` for every square of a terrain with the square's centre and a seeded random source. */
function scatter<T>(grid: Terrain[][], type: Terrain, make: (x: number, z: number, rnd: () => number) => T[]): T[] {
  const out: T[] = [];
  grid.forEach((line, row) =>
    line.forEach((t, col) => {
      if (t !== type) return;
      let seed = col * 928 + row * 317 + 11;
      const rnd = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 4; i++) rnd();
      out.push(...make(col - halfOf(grid.length), row - halfOf(grid.length), rnd));
    }),
  );
  return out;
}

/** Spots around a square that stay clear of the token in the middle */
const CORNERS: [number, number][] = [
  [-0.4, -0.4],
  [0.4, -0.4],
  [-0.4, 0.4],
  [0.4, 0.4],
];

/** Layered fir: three stacked skirts merged into one geometry */
const firGeometry = (() => {
  const parts = [
    [0.5, 0.52, 0.3],
    [0.38, 0.46, 0.56],
    [0.25, 0.42, 0.82],
  ].map(([r, h, y]) => new THREE.ConeGeometry(r, h, 8, 1).translate(0, y, 0).toNonIndexed());
  const g = new THREE.BufferGeometry();
  const pos = parts.flatMap((p) => [...(p.attributes.position.array as Float32Array)]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
})();
const trunkGeometry = new THREE.CylinderGeometry(0.07, 0.1, 0.3, 6).translate(0, 0.1, 0);
const rockGeometry = (() => {
  const g = new THREE.DodecahedronGeometry(0.5, 1).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 0.78 + noise(x * 4 + 9, z * 4 + y * 3) * 0.5;
    p.setXYZ(i, x * k, Math.max(-0.2, y * k), z * k);
  }
  g.computeVertexNormals();
  // Snow settles on the upward faces of the upper half
  const n = g.attributes.normal;
  const colors: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const up = n.getY(i);
    const high = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const c = up > 0.45 && high > 0.16 ? [1.75, 1.85, 2] : [0.85, 0.85, 0.88];
    colors.push(...c, ...c, ...c);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
})();
const tuftGeometry = (() => {
  const g = new THREE.BufferGeometry();
  const v: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    v.push(cx * 0.1 - cz * 0.12, 0, cz * 0.1 + cx * 0.12, cx * 0.1 + cz * 0.12, 0, cz * 0.1 - cx * 0.12, cx * 0.5, 0.9 + (i % 2) * 0.3, cz * 0.5);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
})();

const GREENS = ['#4b9d5c', '#3c8a50', '#5bab60', '#347d4e', '#6fb566'];

function Trees({ grid }: { grid: Terrain[][] }) {
  const { firs, trunks } = useMemo(() => {
    const firs = scatter<Item>(grid, 'forest', (x, z, rnd) =>
      CORNERS.flatMap(([dx, dz]) =>
        Array.from({ length: 2 }, () => {
          const h = 0.34 + rnd() * 0.24;
          const w = h * (0.52 + rnd() * 0.14);
          return { p: [x + dx + (rnd() - 0.5) * 0.18, 0.02, z + dz + (rnd() - 0.5) * 0.18] as [number, number, number], s: [w, h, w] as [number, number, number], r: rnd() * 6, c: GREENS[Math.floor(rnd() * GREENS.length)] };
        }),
      ),
    );
    return { firs, trunks: firs.map((f) => ({ ...f, s: [f.s[1] * 0.6, f.s[1] * 0.6, f.s[1] * 0.6] as [number, number, number], c: '#4a3018' })) };
  }, [grid]);
  return (
    <>
      <Instances geometry={firGeometry} items={firs}>
        <meshStandardMaterial roughness={0.85} flatShading envMapIntensity={0.4} />
      </Instances>
      <Instances geometry={trunkGeometry} items={trunks}>
        <meshStandardMaterial roughness={1} />
      </Instances>
    </>
  );
}

function Rocks({ grid }: { grid: Terrain[][] }) {
  const rocks = useMemo(() => {
    return [
      ...scatter<Item>(grid, 'mountain', (x, z, rnd) =>
        CORNERS.flatMap(([dx, dz], i) => {
          const s = 0.2 + rnd() * 0.16;
          const big = { p: [x + dx, 0.16, z + dz] as [number, number, number], s: [s, s * (1.3 + rnd() * 1.1), s] as [number, number, number], r: rnd() * 6, c: ['#8d8a8c', '#7a777c', '#9b9793'][i % 3] };
          const t = s * 0.55;
          return [big, { ...big, p: [x + dx * 0.72, 0.16, z + dz * 1.08] as [number, number, number], s: [t, t, t] as [number, number, number], r: rnd() * 6 }];
        }),
      ),
      ...scatter<Item>(grid, 'sand', (x, z, rnd) =>
        CORNERS.filter(() => rnd() > 0.45).map(([dx, dz]) => {
          const s = 0.08 + rnd() * 0.09;
          return { p: [x + dx, 0.05, z + dz] as [number, number, number], s: [s * 1.3, s * 0.8, s] as [number, number, number], r: rnd() * 6, c: '#b98f58' };
        }),
      ),
    ];
  }, [grid]);
  return (
    <Instances geometry={rockGeometry} items={rocks}>
      <meshStandardMaterial vertexColors roughness={0.95} flatShading envMapIntensity={0.4} />
    </Instances>
  );
}

function Tufts({ grid }: { grid: Terrain[][] }) {
  const items = useMemo(
    () =>
      scatter<Item>(grid, 'plains', (x, z, rnd) =>
        CORNERS.filter(() => rnd() > 0.35).map(([dx, dz]) => {
          const s = 0.09 + rnd() * 0.08;
          return { p: [x + dx + (rnd() - 0.5) * 0.16, 0, z + dz + (rnd() - 0.5) * 0.16] as [number, number, number], s: [s, s * 1.2, s] as [number, number, number], r: rnd() * 6, c: ['#7d9a3c', '#94a94a', '#62853a'][Math.floor(rnd() * 3)] };
        }),
      ),
    [grid],
  );
  return (
    <Instances geometry={tuftGeometry} items={items}>
      <meshStandardMaterial roughness={1} side={THREE.DoubleSide} envMapIntensity={0.3} />
    </Instances>
  );
}

/** Carved wooden frame with gilt lines and a glowing gem on each corner, on a slab of dark stone. */
export const TableFrame = memo(function TableFrame({ size }: { size: number }) {
  const L = size / 2;
  const W = 0.42;
  return (
    <group>
      <mesh position={[0, -0.52, 0]} receiveShadow>
        <boxGeometry args={[size + W * 2 + 0.5, 0.5, size + W * 2 + 0.5]} />
        <meshStandardMaterial color="#1b1a24" roughness={0.9} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
          <mesh position={[0, -0.02, L + W / 2]} castShadow receiveShadow>
            <boxGeometry args={[size + W * 2, 0.5, W]} />
            <meshStandardMaterial color="#42280f" roughness={0.55} metalness={0.1} />
          </mesh>
          {[0.05, W - 0.05].map((o) => (
            <mesh key={o} position={[0, 0.232, L + o]}>
              <boxGeometry args={[size + (o > 0.1 ? W * 2 - 0.1 : 0.1), 0.02, 0.045]} />
              <meshStandardMaterial color="#e2b660" roughness={0.28} metalness={1} />
            </mesh>
          ))}
          <group position={[L + W / 2, 0.2, L + W / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.27, 0.33, 0.24, 8]} />
              <meshStandardMaterial color="#c99643" roughness={0.3} metalness={1} />
            </mesh>
            <mesh position={[0, 0.15, 0]} scale={[1, 0.75, 1]}>
              <octahedronGeometry args={[0.17]} />
              <meshStandardMaterial color={i === 0 || i === 3 ? '#1f86d6' : '#d0281c'} emissive={i === 0 || i === 3 ? '#2ea6ff' : '#ff3322'} emissiveIntensity={0.55} roughness={0.15} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
});
