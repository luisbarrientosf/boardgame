import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { glowTexture, TEAM } from './materials';

/** How far the frame reaches beyond the squares */
export const FRAME_WIDTH = 0.62;
/** Highest point of the frame (the gems of the corners) */
export const FRAME_TOP = 0.42;

type Profile = [out: number, y: number][];
/** Cross sections, from the squares outwards */
const LIP: Profile = [[0, -0.2], [0, 0.07], [0.015, 0.1], [0.045, 0.11], [0.075, 0.1], [0.09, 0.07]];
const BAND: Profile = [[0.09, 0.055], [0.12, 0.085], [0.4, 0.085], [0.43, 0.055]];
const ROPE: Profile = [[0.43, 0.05], [0.435, 0.11], [0.46, 0.145], [0.5, 0.155], [0.54, 0.14], [0.565, 0.1], [0.57, 0.03]];
const SKIRT: Profile = [[0.57, 0.04], [0.6, 0.0], [0.605, -0.1], [0.56, -0.16], [0.56, -0.42], [0.62, -0.5], [0.62, -0.62], [0.3, -0.7]];
const LEDGE: Profile = [[0.555, -0.16], [0.59, -0.165], [0.605, -0.19], [0.59, -0.215], [0.555, -0.22]];

/** A square ring with mitred corners: the cross section is swept along the four sides. `u` counts one repeat per square. */
function sweep(profile: Profile, half: number, smooth: boolean): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const segment = profile.slice(1).map(([o, y], i) => {
    const [o0, y0] = profile[i];
    const length = Math.hypot(o - o0, y - y0);
    // Left of the direction of travel: upwards on top, outwards on the outer side
    return { n: [-(y - y0) / length, (o - o0) / length] as [number, number], length };
  });
  const total = segment.reduce((a, s) => a + s.length, 0);
  const at = (i: number, k: number): [number, number] => {
    if (!smooth) return segment[k].n;
    const [a, b] = [segment[Math.max(0, i - 1)].n, segment[Math.min(segment.length - 1, i)].n];
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  for (let side = 0; side < 4; side++) {
    const [cos, sin] = [Math.round(Math.cos((side * Math.PI) / 2)), Math.round(Math.sin((side * Math.PI) / 2))];
    const push = (along: number, i: number, k: number, v: number) => {
      const [o, y] = profile[i];
      const z = half + o;
      const x = along * z;
      const [nz, ny] = at(i, k);
      position.push(x * cos + z * sin, y, -x * sin + z * cos);
      normal.push(nz * sin, ny, nz * cos);
      uv.push(x + half, v);
    };
    let run = 0;
    segment.forEach((s, k) => {
      const [v0, v1] = [run / total, (run + s.length) / total];
      run += s.length;
      push(-1, k, k, v0), push(1, k, k, v0), push(1, k + 1, k, v1);
      push(-1, k, k, v0), push(1, k + 1, k, v1), push(-1, k + 1, k, v1);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Midnight enamel with a braid of gold wire, one repeat per square: color and surface (rough / metal). */
const enamel = (() => {
  const W = 512;
  const H = 176;
  const layer = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c.getContext('2d')!;
  };
  const [color, surface, height] = [layer(), layer(), layer()];
  const base = color.createLinearGradient(0, 0, 0, H);
  ['#0b1024', '#1d2a52', '#0b1024'].forEach((c, i) => base.addColorStop(i / 2, c));
  color.fillStyle = base;
  color.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    color.fillStyle = `rgb(${120 + (i % 80)} ${150 + (i % 60)} 255 / ${0.03 + ((i * 7) % 10) / 160})`;
    color.fillRect((i * 197) % W, (i * 83) % H, 2, 2);
  }
  surface.fillStyle = 'rgb(0 185 0)';
  surface.fillRect(0, 0, W, H);
  height.fillStyle = '#555';
  height.fillRect(0, 0, W, H);
  /** Draws on the three layers at once: gold wire over a dark groove */
  const wire = (path: (c: CanvasRenderingContext2D) => void, width: number, fill = false) => {
    for (const [c, groove, metal] of [[color, 'rgb(3 5 14 / 0.9)', ''], [surface, 'rgb(0 215 0)', 'rgb(0 88 255)'], [height, '#222', '#fff']] as const) {
      const gold = c === color ? c.createLinearGradient(0, 0, W * 0.3, H) : null;
      ['#fff0bd', '#dca648', '#fbe29a', '#a87328'].forEach((s, i) => gold?.addColorStop(i / 3, s));
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      path(c);
      c.strokeStyle = groove;
      c.lineWidth = width + 9;
      c.stroke();
      c.strokeStyle = c.fillStyle = gold ?? metal;
      c.lineWidth = width;
      if (fill) c.fill();
      c.stroke();
    }
  };
  // Two strands that cross twice per square, drawn in short pieces so each passes over and under the other
  const strand = (phase: number, from: number, to: number) => (c: CanvasRenderingContext2D) => {
    for (let k = 0; k <= 24; k++) {
      const x = from + ((to - from) * k) / 24;
      const y = H / 2 + Math.sin((x / W) * Math.PI * 4 + phase) * H * 0.3;
      if (k) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
  };
  const q = W / 4;
  wire(strand(0, -q, W + q), 11);
  wire(strand(Math.PI, -q, W + q), 11);
  for (const i of [0, 2, 4]) wire(strand(0, i * q - q * 0.36, i * q + q * 0.36), 11);
  // A lozenge inside each eye of the braid
  for (const x of [q / 2, q * 1.5, q * 2.5, q * 3.5])
    wire((c) => {
      c.moveTo(x, H / 2 - 20);
      c.lineTo(x + 15, H / 2);
      c.lineTo(x, H / 2 + 20);
      c.lineTo(x - 15, H / 2);
      c.closePath();
    }, 2, true);
  const texture = (c: CanvasRenderingContext2D, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c.canvas);
    t.wrapS = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: texture(color, true), surface: texture(surface, false), height: texture(height, false) };
})();

/** Dark walnut with a long grain */
const walnut = (() => {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a2c17';
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 150; i++) {
    const y = (i * 61.8) % 256;
    ctx.strokeStyle = i % 3 ? `rgb(28 14 6 / ${0.12 + (i % 7) / 22})` : 'rgb(150 98 52 / 0.2)';
    ctx.lineWidth = 0.6 + (i % 4) * 0.7;
    ctx.beginPath();
    // Whole waves, so the pattern repeats without a seam
    for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, y + Math.sin((x / 512) * Math.PI * 2 * (1 + (i % 2)) + i) * 5);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
})();

/** Cast bracket that hugs a corner: a quarter shield with a scalloped inner edge */
const bracket = (inset: number, depth: number, top: number) => {
  const s = new THREE.Shape();
  const [a, b] = [FRAME_WIDTH + 0.02, -0.36];
  s.moveTo(b, 0.05);
  s.quadraticCurveTo(-0.2, 0.09, -0.12, 0.0);
  s.quadraticCurveTo(-0.02, -0.02, 0, -0.12);
  s.quadraticCurveTo(0.09, -0.2, 0.05, b);
  s.lineTo(a - 0.1, b);
  s.quadraticCurveTo(a, b + 0.02, a, b + 0.14);
  s.lineTo(a, a - 0.16);
  s.quadraticCurveTo(a, a, a - 0.16, a);
  s.lineTo(b + 0.14, a);
  s.quadraticCurveTo(b + 0.02, a, b, a - 0.1);
  s.closePath();
  // Drawn on x / z (y of the shape = z of the table)
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelOffset: -inset, bevelSegments: 4, curveSegments: 10 }).rotateX(Math.PI / 2).translate(0, top, 0);
};
const bracketGeometry = bracket(0, 0.13, 0.17);
/** Enamel set into the bracket */
const inlayGeometry = bracket(0.085, 0.02, 0.185);
/** Brilliant cut */
const gemGeometry = (() => {
  const g = new THREE.LatheGeometry([[0, -0.1], [0.19, 0.02], [0.19, 0.045], [0.12, 0.115], [0, 0.125]].map(([x, y]) => new THREE.Vector2(x, y)), 8).toNonIndexed();
  g.computeVertexNormals();
  return g;
})();

const GOLD = { color: '#dba64c', metalness: 1, roughness: 0.27 } as const;

/** One corner: bracket, bezel, gem in the color of its player and four claws. Turned so its outside looks at +x +z. */
function Corner({ team }: { team: (typeof TEAM)['ally'] }) {
  return (
    <group>
      <mesh geometry={bracketGeometry} castShadow receiveShadow>
        <meshStandardMaterial {...GOLD} color="#c18f3f" roughness={0.36} />
      </mesh>
      <mesh geometry={inlayGeometry} receiveShadow>
        <meshStandardMaterial color={team.dark} roughness={0.55} metalness={0.35} />
      </mesh>
      <group position={[0.28, 0.21, 0.28]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.205, 0.042, 10, 32]} />
          <meshStandardMaterial {...GOLD} />
        </mesh>
        <mesh position={[0, 0.03, 0]} geometry={gemGeometry} castShadow>
          <meshPhysicalMaterial color={team.rim} emissive={team.rim} emissiveIntensity={0.7} roughness={0.12} envMapIntensity={0.6} flatShading />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.cos((i * Math.PI) / 2 + Math.PI / 4) * 0.185, 0.045, Math.sin((i * Math.PI) / 2 + Math.PI / 4) * 0.185]}>
            <sphereGeometry args={[0.038, 10, 8]} />
            <meshStandardMaterial {...GOLD} color="#f2cd7c" />
          </mesh>
        ))}
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <planeGeometry args={[1.25, 1.25]} />
          <meshBasicMaterial map={glowTexture} color={team.glow} transparent opacity={0.34} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Frame of the 3D table: a polished gold lip around the squares, a band of midnight enamel with a gold braid, a
 * rounded gold moulding and a walnut base. Gems and a line of light show whose side is whose.
 */
export const TableFrame = memo(function TableFrame({ size }: { size: number }) {
  const half = size / 2;
  const parts = useMemo(() => ({ lip: sweep(LIP, half, true), band: sweep(BAND, half, false), rope: sweep(ROPE, half, true), skirt: sweep(SKIRT, half, false), ledge: sweep(LEDGE, half, true) }), [half]);
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts]);
  const corner = half;
  return (
    <group>
      {/* Closes the table under the squares */}
      <mesh position={[0, -0.45, 0]}>
        <boxGeometry args={[size + 0.6, 0.4, size + 0.6]} />
        <meshStandardMaterial color="#15121a" roughness={0.9} />
      </mesh>
      <mesh geometry={parts.lip} castShadow receiveShadow>
        <meshStandardMaterial {...GOLD} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.band} receiveShadow>
        <meshStandardMaterial map={enamel.map} metalnessMap={enamel.surface} roughnessMap={enamel.surface} bumpMap={enamel.height} bumpScale={1.4} metalness={1} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.rope} castShadow receiveShadow>
        <meshStandardMaterial {...GOLD} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.skirt} castShadow receiveShadow>
        <meshStandardMaterial map={walnut} roughness={0.5} metalness={0.05} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={parts.ledge}>
        <meshStandardMaterial {...GOLD} side={THREE.DoubleSide} />
      </mesh>
      {/* Each player's side: a line of light set in the lip */}
      {([[1, TEAM.ally], [-1, TEAM.foe]] as const).map(([side, team]) => (
        <group key={side} position={[0, 0.115, side * (half + 0.045)]}>
          <mesh>
            <boxGeometry args={[size - 0.5, 0.012, 0.032]} />
            <meshBasicMaterial color={team.glow} toneMapped={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <planeGeometry args={[size * 1.15, 0.5]} />
            <meshBasicMaterial map={glowTexture} color={team.glow} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Studs in the middle of each side */}
      {[0, 1, 2, 3].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
          <mesh position={[0, 0.1, half + 0.26]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <boxGeometry args={[0.2, 0.09, 0.2]} />
            <meshStandardMaterial {...GOLD} />
          </mesh>
          <mesh position={[0, 0.155, half + 0.26]} scale={[0.55, 0.45, 0.55]} geometry={gemGeometry}>
            <meshPhysicalMaterial color="#7b8fd0" emissive="#4a5fb0" emissiveIntensity={0.4} roughness={0.12} envMapIntensity={0.6} flatShading />
          </mesh>
        </group>
      ))}
      {/* The bracket's outside looks at +x +z: near right, then around the table */}
      {([[1, 1, 0], [1, -1, Math.PI / 2], [-1, -1, Math.PI], [-1, 1, -Math.PI / 2]] as const).map(([x, z, turn]) => (
        <group key={`${x}${z}`} position={[x * corner, 0, z * corner]} rotation={[0, turn, 0]}>
          <Corner team={z > 0 ? TEAM.ally : TEAM.foe} />
        </group>
      ))}
    </group>
  );
});
