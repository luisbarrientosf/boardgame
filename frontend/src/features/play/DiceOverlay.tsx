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
    const t = setTimeout(() => setShown((s) => (s?.seq === roll.seq ? null : s)), 2600);
    return () => clearTimeout(t);
  }, [roll?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AnimatePresence>
      {shown && (
        <motion.div
          key={shown.seq}
          className="pointer-events-none fixed inset-0 z-[45] grid place-items-center bg-[radial-gradient(circle_at_center,rgb(0_0_0/0.45),transparent_45%)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35 } }}
        >
          <div className="flex flex-col items-center">
            <div className="h-[220px] w-[min(520px,90vw)]">
              <Canvas camera={{ position: [0, 2.2, 6], fov: 40 }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
                <ambientLight intensity={0.9} />
                <directionalLight position={[3, 6, 5]} intensity={1.6} />
                <directionalLight position={[-4, 2, -2]} intensity={0.4} color="#a78bfa" />
                <DiceSet roll={shown} />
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

function DiceSet({ roll }: { roll: DiceRoll }) {
  const sides = useMemo(() => sidesOf(roll), [roll]);
  const n = roll.rolls.length;
  return (
    <>
      {roll.rolls.map((value, i) => (
        <Die key={i} sides={sides[i]} value={value} x={(i - (n - 1) / 2) * 1.9} delay={i * 0.12} />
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

function numberTexture(text: string, bg = '#f5f5f4', fg = '#171717', size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = fg;
  ctx.font = `bold ${size * 0.62}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, size / 2, size / 2 + size * 0.04);
  if (text === '6' || text === '9') ctx.fillRect(size * 0.36, size * 0.84, size * 0.28, size * 0.05);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function Die({ sides, value, x, delay }: { sides: number; value: number; x: number; delay: number }) {
  const ref = useRef<THREE.Group>(null);
  const label = useRef<THREE.Sprite>(null);
  const start = useRef<number | null>(null);
  const spin = useMemo(() => [2 + Math.floor(Math.random() * 2), 2 + Math.floor(Math.random() * 2), 1 + Math.floor(Math.random() * 2)], []);

  const { geometry, materials, target } = useMemo(() => {
    if (sides === 6) {
      return {
        geometry: new THREE.BoxGeometry(1.15, 1.15, 1.15),
        materials: D6_FACE_VALUES.map((v) => new THREE.MeshStandardMaterial({ map: numberTexture(String(v)), roughness: 0.35 })),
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
    const color = sides === 4 ? '#fca5a5' : '#93c5fd';
    return {
      geometry: geo,
      materials: [new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.1, flatShading: true })],
      target: [0.4, 0.6, 0.2] as [number, number, number],
    };
  }, [sides, value]);
  const labelTex = useMemo(() => (sides === 6 ? null : numberTexture(String(value), 'rgba(0,0,0,0)', sides === 2 ? '#451a03' : '#fde68a')), [sides, value]);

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
      {labelTex && (
        <sprite ref={label} position={[x, 0.15, 1.05]} visible={false}>
          <spriteMaterial map={labelTex} transparent depthTest={false} />
        </sprite>
      )}
    </>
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
  const label = roll.kind === 'spell' ? (effect === 'heal' ? 'HEALED' : effect === 'haste' ? 'SQUARES' : 'DAMAGE') : roll.kind === 'attack' ? 'DAMAGE' : roll.kind === 'heal' ? 'HEALED' : 'SQUARES';
  const big = Math.min(roll.total, 14);
  return (
    <div className={`-mt-6 flex min-h-[90px] flex-col items-center rounded-2xl px-6 py-2 transition-colors duration-300 ${step > 0 ? 'bg-black/60 backdrop-blur-sm' : ''}`}>
      <div className="flex items-center gap-2 font-display text-2xl font-extrabold text-neutral-100 drop-shadow-[0_2px_6px_rgb(0_0_0)]">
        {parts.map((p, i) => (
          <AnimatePresence key={i}>
            {step > i && (
              <motion.span initial={{ scale: 2, opacity: 0, y: -10 }} animate={{ scale: 1, opacity: 1, y: 0 }} className="flex items-center gap-2">
                {i > 0 && <span className="text-neutral-400">+</span>}
                <span className={i === 0 && roll.base ? 'text-neutral-300' : 'text-amber-200'}>{p}</span>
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
            className={`mt-1 font-display font-extrabold drop-shadow-[0_3px_8px_rgb(0_0_0)] ${mine ? 'text-amber-300' : 'text-red-400'}`}
            style={{ fontSize: `${2.2 + big * 0.18}rem`, lineHeight: 1 }}
          >
            {roll.total} <span className="text-base tracking-widest text-neutral-300">{label}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
