import { Canvas, useFrame } from '@react-three/fiber';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { DiceRoll } from '../../shared/api/types';
import { useCatalog } from '../../shared/store/catalog';

/**
 * 3D dice in the middle of the screen for every roll (three.js via react-three-fiber),
 * followed by the animated total. Pointer-events free, so it never blocks the game.
 */
export default function DiceOverlay({ roll, mineId }: { roll: DiceRoll | null; mineId: string }) {
  const firstSeq = useRef(roll?.seq ?? 0);
  const [shown, setShown] = useState<DiceRoll | null>(null);
  useEffect(() => {
    // Flat damage (no dice, spec 008) skips the dice show: the board's damage number is enough.
    if (!roll || roll.seq === firstSeq.current || !roll.rolls.length) return;
    setShown(roll);
    const t = setTimeout(() => setShown((s) => (s?.seq === roll.seq ? null : s)), 2300);
    return () => clearTimeout(t);
  }, [roll?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AnimatePresence>
      {shown && (
        <motion.div
          key={shown.seq}
          className="pointer-events-none fixed inset-0 z-[45] grid place-items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35 } }}
        >
          {/* Dims the table only while the dice roll: the blow lands in full light */}
          <motion.div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgb(5_7_18/0.7),transparent_50%)]" animate={{ opacity: [1, 1, 0.25] }} transition={{ duration: 1.3, times: [0, 0.8, 1] }} />
          <div className="relative flex flex-col items-center">
            <div className="h-[220px] w-[min(520px,90vw)]">
              <Canvas camera={{ position: [0, 2.2, 6], fov: 40 }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
                <ambientLight intensity={0.8} />
                <directionalLight position={[3, 6, 5]} intensity={2.4} />
                <directionalLight position={[-5, 1, 3]} intensity={1.6} color={shown.playerId === mineId ? '#59c7ff' : '#ff7a6a'} />
                <pointLight position={[0, 1, 4]} intensity={10} color="#ffe7b0" />
                <DiceSet roll={shown} mine={shown.playerId === mineId} />
              </Canvas>
            </div>
            <Total roll={shown} mine={shown.playerId === mineId} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function sidesOf(roll: DiceRoll): number[] {
  // formula like "2+1d6+1d4": expand dice in order
  const out: number[] = [];
  for (const m of roll.formula.matchAll(/(\d+)d(\d+)/g)) for (let i = 0; i < Number(m[1]); i++) out.push(Number(m[2]));
  return out.length === roll.rolls.length ? out : roll.rolls.map(() => 6);
}

function DiceSet({ roll, mine }: { roll: DiceRoll; mine: boolean }) {
  const sides = useMemo(() => sidesOf(roll), [roll]);
  const n = roll.rolls.length;
  return (
    <>
      {roll.rolls.map((value, i) => (
        <Die key={i} mine={mine} sides={sides[i]} value={value} x={(i - (n - 1) / 2) * 1.9} delay={i * 0.12} />
      ))}
    </>
  );
}

// ------------------------------------------------------------------------------------------- die

const FACE_ROT: Record<number, [number, number, number]> = {
  // Box faces: +x=1, -x=6, +y=2, -y=5, +z=3, -z=4. Rotation that brings each value to face the camera (+z).
  1: [0, -Math.PI / 2, 0],
  6: [0, Math.PI / 2, 0],
  2: [Math.PI / 2, 0, 0],
  5: [-Math.PI / 2, 0, 0],
  3: [0, 0, 0],
  4: [0, Math.PI, 0],
};
const D6_FACE_VALUES = [1, 6, 2, 5, 3, 4];

/** Lacquer colours of the dice: blue for you, red for the enemy */
const LACQUER = { mine: ['#2f86c4', '#0c2a48'], foe: ['#c9412f', '#470d0c'] } as const;
const GILT = '#f6d998';

/** Die face: coloured lacquer with a gilt frame and number; without `skin`, just the number on a clear background. */
function numberTexture(text: string, skin?: readonly [string, string], size = 192) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  if (skin) {
    const g = ctx.createRadialGradient(size * 0.4, size * 0.35, size * 0.05, size / 2, size / 2, size * 0.75);
    g.addColorStop(0, skin[0]);
    g.addColorStop(1, skin[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = GILT;
    ctx.lineWidth = size * 0.035;
    ctx.strokeRect(size * 0.07, size * 0.07, size * 0.86, size * 0.86);
  }
  ctx.font = `900 ${size * 0.58}px "Cinzel Variable", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.07;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgb(8 6 4 / 0.9)';
  ctx.strokeText(text, size / 2, size / 2 + size * 0.03);
  ctx.fillStyle = '#fff0c9';
  ctx.fillText(text, size / 2, size / 2 + size * 0.03);
  if (skin && text === '6') ctx.fillRect(size * 0.38, size * 0.8, size * 0.24, size * 0.035);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function Die({ sides, value, x, delay, mine }: { sides: number; value: number; x: number; delay: number; mine: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const label = useRef<THREE.Sprite>(null);
  const start = useRef<number | null>(null);
  const spin = useMemo(() => [2 + Math.floor(Math.random() * 2), 2 + Math.floor(Math.random() * 2), 1 + Math.floor(Math.random() * 2)], []);

  const { geometry, materials, target } = useMemo(() => {
    const skin = mine ? LACQUER.mine : LACQUER.foe;
    const gloss = { roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.15 };
    if (sides === 6) {
      return {
        geometry: new THREE.BoxGeometry(1.15, 1.15, 1.15),
        materials: D6_FACE_VALUES.map((v) => new THREE.MeshPhysicalMaterial({ map: numberTexture(String(v), skin), ...gloss })),
        target: FACE_ROT[value] ?? [0, 0, 0],
      };
    }
    if (sides === 2) {
      // d2 is a gold coin that lands face-up toward the camera
      return {
        geometry: new THREE.CylinderGeometry(0.8, 0.8, 0.14, 48),
        materials: [new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.25, metalness: 0.7 })],
        target: [Math.PI / 2, 0, 0] as [number, number, number],
      };
    }
    const geo = sides === 4 ? new THREE.TetrahedronGeometry(0.95) : new THREE.OctahedronGeometry(0.85);
    return {
      geometry: geo,
      materials: [new THREE.MeshPhysicalMaterial({ color: skin[0], flatShading: true, ...gloss })],
      target: [0.4, 0.6, 0.2] as [number, number, number],
    };
  }, [sides, value, mine]);
  const labelTex = useMemo(() => (sides === 6 ? null : numberTexture(String(value))), [sides, value]);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    if (start.current === null) start.current = clock.elapsedTime + delay;
    const t = Math.min(1, Math.max(0, (clock.elapsedTime - start.current) / 0.95));
    const ease = 1 - Math.pow(1 - t, 3);
    const left = 1 - ease;
    // Ends exactly on the target face: whole extra turns that shrink to zero.
    ref.current.rotation.set(target[0] + left * spin[0] * Math.PI * 2, target[1] + left * spin[1] * Math.PI * 2, target[2] + left * spin[2] * Math.PI * 2);
    // Toss: arc up and land with a small bounce
    const bounce = t < 1 ? Math.sin(t * Math.PI) * 1.4 * (1 - t * 0.4) : 0;
    ref.current.position.set(x, bounce, 0);
    const s = t === 0 ? 0.001 : 1 + (t >= 1 ? Math.max(0, 0.18 - (clock.elapsedTime - start.current - 0.95) * 0.6) : 0);
    ref.current.scale.setScalar(s);
    if (label.current) {
      const shown = t >= 1;
      label.current.visible = shown;
      label.current.scale.setScalar(shown ? 1.2 : 0.01);
    }
  });

  return (
    <>
      <group ref={ref}>
        <mesh geometry={geometry} material={materials.length === 1 ? materials[0] : materials} />
      </group>
      {sides !== 6 && sides !== 2 && (
        // Gilt edges for the gem-shaped dice
        <GiltEdges geometry={geometry} parent={ref} />
      )}
      {labelTex && (
        <sprite ref={label} position={[x, 0.15, 1.05]} visible={false}>
          <spriteMaterial map={labelTex} transparent depthTest={false} />
        </sprite>
      )}
    </>
  );
}

function GiltEdges({ geometry, parent }: { geometry: THREE.BufferGeometry; parent: React.RefObject<THREE.Group | null> }) {
  const lines = useRef<THREE.LineSegments>(null);
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry), [geometry]);
  useFrame(() => {
    if (!lines.current || !parent.current) return;
    lines.current.position.copy(parent.current.position);
    lines.current.rotation.copy(parent.current.rotation);
    lines.current.scale.copy(parent.current.scale).multiplyScalar(1.004);
  });
  return (
    <lineSegments ref={lines} geometry={edges}>
      <lineBasicMaterial color={GILT} />
    </lineSegments>
  );
}

// ------------------------------------------------------------------------------------------- total

function Total({ roll, mine }: { roll: DiceRoll; mine: boolean }) {
  const [step, setStep] = useState(0);
  const parts = [...(roll.base ? [roll.base] : []), ...roll.rolls];
  useEffect(() => {
    const timers = parts.map((_, i) => setTimeout(() => setStep(i + 1), 1050 + i * 180));
    timers.push(setTimeout(() => setStep(parts.length + 1), 1150 + parts.length * 180));
    return () => timers.forEach(clearTimeout);
  }, [roll.seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const effect = roll.spell ? useCatalog.getState().cards[roll.spell]?.spell?.effect : undefined;
  const label = roll.kind === 'spell' ? (effect === 'heal' ? 'healed' : effect === 'haste' ? 'squares' : 'damage') : roll.kind === 'attack' ? 'damage' : roll.kind === 'heal' ? 'healed' : 'squares';
  const big = Math.min(roll.total, 14);
  return (
    <div className={`-mt-6 flex min-h-[90px] flex-col items-center px-10 py-2 transition-opacity duration-300 ${step > 0 ? 'bg-[radial-gradient(closest-side,rgb(5_7_18/0.9),transparent)]' : ''}`}>
      <div className="flex items-center gap-2 font-display text-2xl font-extrabold text-parchment drop-shadow-[0_2px_6px_rgb(0_0_0)]">
        {parts.length > 1 && parts.map((p, i) => (
          <AnimatePresence key={i}>
            {step > i && (
              <motion.span initial={{ scale: 2, opacity: 0, y: -10 }} animate={{ scale: 1, opacity: 1, y: 0 }} className="flex items-center gap-2">
                {i > 0 && <span className="text-mist">+</span>}
                <span className={i === 0 && roll.base ? 'text-parchment' : 'text-gold'}>{p}</span>
              </motion.span>
            )}
          </AnimatePresence>
        ))}
      </div>
      <AnimatePresence>
        {step > parts.length && (
          <motion.p
            initial={{ scale: 3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 12 }}
            className={`mt-1 font-display font-black ${mine ? 'text-metal' : 'text-[#ff8b7a] [text-shadow:0_3px_8px_#000]'}`}
            style={{ fontSize: `${2.2 + big * 0.18}rem`, lineHeight: 1 }}
          >
            {roll.total} <span className="text-base tracking-widest">{label}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
