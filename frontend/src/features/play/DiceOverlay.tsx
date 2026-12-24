import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { DiceRoll } from '../../shared/api/types';
import { dieMaterials, dieModel, studioLight } from '../../shared/dice/die';
import { DICE_SKINS, type DiceLook } from '../../shared/dice/skins';
import { useCatalog } from '../../shared/store/catalog';
import { diceSides, rollLabel } from './DiceTray';

const SHOW_MS = 2300;

interface Props {
  roll: DiceRoll | null;
  mineId: string;
  /** Dice of each player */
  looks: { mine: DiceLook; foe: DiceLook };
}

/**
 * 3D dice in the middle of the screen for every roll, followed by the animated total. The canvas stays mounted
 * (asleep) during the match, so a roll starts without building a WebGL context. It never takes the pointer.
 */
export default function DiceOverlay({ roll, mineId, looks }: Props) {
  const firstSeq = useRef(roll?.seq ?? 0);
  const [shown, setShown] = useState<DiceRoll | null>(null);
  useEffect(() => {
    // Flat damage (no dice, spec 008) skips the dice show: the board's damage number is enough.
    if (!roll || roll.seq === firstSeq.current || !roll.rolls.length) return;
    setShown(roll);
    const t = setTimeout(() => setShown((s) => (s?.seq === roll.seq ? null : s)), SHOW_MS);
    return () => clearTimeout(t);
  }, [roll?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = shown?.playerId === mineId;
  // The dice keep their place while the overlay fades out
  const last = useRef<DiceRoll | null>(null);
  if (shown) last.current = shown;
  const drawn = last.current;
  const [asleep, setAsleep] = useState(true);
  useEffect(() => {
    if (shown) return setAsleep(false);
    const t = setTimeout(() => setAsleep(true), 400);
    return () => clearTimeout(t);
  }, [shown]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[45] grid place-items-center">
      <AnimatePresence>
        {/* Dims the table only while the dice roll: the blow lands in full light */}
        {shown && (
          <motion.div
            key={shown.seq}
            className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgb(5_7_18/0.72),transparent_52%)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0.25] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.3, times: [0, 0.12, 0.8, 1] }}
          />
        )}
      </AnimatePresence>
      <div className="relative flex flex-col items-center">
        <div className="relative h-[270px] w-[min(620px,96vw)]">
          {/* Taller than its place, and faded at the edges: the dice come in from outside without a visible cut */}
          <div className={`absolute inset-x-0 -inset-y-[80px] [mask-image:linear-gradient(transparent,#000_16%,#000_84%,transparent)] transition-opacity ${shown ? 'opacity-100 duration-75' : 'opacity-0 duration-300'}`} data-dice-canvas={shown ? 'rolling' : 'idle'}>
            {/* The canvas turns the pointer back on by itself: without this it would swallow every click on the board */}
            <Canvas style={{ pointerEvents: 'none' }} frameloop={asleep ? 'demand' : 'always'} camera={{ position: [0, 6.6, 5.2], fov: 52 }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
              <DiceLights side={drawn && drawn.playerId !== mineId ? '#ff7a6a' : '#59c7ff'} />
              <WarmUp looks={[looks.mine, looks.foe]} />
              {drawn && <DiceSet key={drawn.seq} roll={drawn} mine={drawn.playerId === mineId} look={drawn.playerId === mineId ? looks.mine : looks.foe} />}
            </Canvas>
          </div>
        </div>
        <div className="-mt-8 min-h-[90px]">
          <AnimatePresence>
            {shown && (
              <motion.div key={shown.seq} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
                <Total roll={shown} mine={mine} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/** Lights and reflections shared by the dice of the table and of the profile. `side` tints the rim light. */
export function DiceLights({ side }: { side: string }) {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const env = studioLight(gl);
    scene.environment = env;
    invalidate();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene, invalidate]);
  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[6, 7, 0.5]} intensity={2.4} color="#fff3dc" />
      <directionalLight position={[-6, 2, -2]} intensity={2.4} color={side} />
    </>
  );
}

/** Uploads the dice of both players while nothing is happening, so the first roll does not stutter. */
function WarmUp({ looks }: { looks: DiceLook[] }) {
  const { gl, scene, camera, invalidate } = useThree();
  const [step, setStep] = useState(0);
  const jobs = useMemo(() => [...new Set(looks)].flatMap((look) => [2, 4, 6, 8].map((sides) => ({ look, sides }))), [looks.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (step >= jobs.length) return;
    // One die per idle moment: painting all of them at once would freeze the board
    const next = setTimeout(async () => {
      await document.fonts.load('900 80px "Cinzel Variable"').catch(() => undefined);
      const { look, sides } = jobs[step];
      const mesh = new THREE.Mesh(dieModel(sides).geometry, dieMaterials(look, sides));
      mesh.scale.setScalar(0.001);
      mesh.frustumCulled = false;
      scene.add(mesh);
      gl.compile(scene, camera);
      for (const m of mesh.material as THREE.MeshPhysicalMaterial[]) for (const tex of [m.map, m.bumpMap, m.roughnessMap, m.emissiveMap]) if (tex) gl.initTexture(tex);
      scene.remove(mesh);
      invalidate();
      setStep((s) => s + 1);
    }, 260);
    return () => clearTimeout(next);
  }, [step, jobs, gl, scene, camera, invalidate]);
  return null;
}

/** Room each die takes, in world units */
const GAP = 1.95;

function DiceSet({ roll, mine, look }: { roll: DiceRoll; mine: boolean; look: DiceLook }) {
  const sides = useMemo(() => diceSides(roll), [roll]);
  const n = roll.rolls.length;
  const width = useThree((s) => s.viewport.width);
  // Many dice on a narrow screen: smaller instead of cut
  const scale = Math.min(1.12, (width * 0.94) / (n * GAP));
  return (
    <group scale={scale}>
      {roll.rolls.map((value, i) => (
        <Die key={i} look={look} sides={sides[i]} value={value} x={(i - (n - 1) / 2) * GAP} delay={i * 0.08} from={mine ? 1 : -1} />
      ))}
    </group>
  );
}

// ------------------------------------------------------------------------------------------- die

const ROLL_S = 0.95;
/** Direction the winning face looks at: almost at the camera, leaning a little so its neighbours are seen */
const TOWARDS_CAMERA = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(0.05, 7.4, 4.1), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));

const soft = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgb(255 255 255 / 1)');
  g.addColorStop(0.45, 'rgb(255 255 255 / 0.55)');
  g.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
})();

const SPARKS = 14;

/** One die: thrown from its owner's side, bounces three times, stops showing its value and lights up. */
function Die({ look, sides, value, x, delay, from }: { look: DiceLook; sides: number; value: number; x: number; delay: number; from: 1 | -1 }) {
  const { geometry, facing } = dieModel(sides);
  const materials = dieMaterials(look, sides);
  const skin = DICE_SKINS[look];
  const best = sides > 2 && value === sides;
  const body = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const sparks = useRef<THREE.Group>(null);
  const start = useRef<number | null>(null);
  const throwing = useMemo(
    () => ({
      axis: new THREE.Vector3(1, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6).normalize(),
      turns: (2.3 + Math.random() * 1.2) * Math.PI * 2 * -from,
      x: x * 0.5 + (Math.random() - 0.5) * 2.4,
      yaw: (Math.random() - 0.5) * 0.22,
      sparks: Array.from({ length: SPARKS }, (_, i) => {
        const a = (i / SPARKS) * Math.PI * 2 + Math.random() * 0.4;
        return { x: Math.cos(a), z: Math.sin(a), v: 1.1 + Math.random() * 0.9, size: 0.09 + Math.random() * 0.11 };
      }),
    }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const target = useMemo(() => {
    const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), throwing.yaw);
    return TOWARDS_CAMERA.clone().multiply(lean).multiply(facing[(value - 1) % facing.length]);
  }, [facing, value, throwing]);

  useFrame(() => {
    if (!body.current) return;
    start.current ??= performance.now() + delay * 1000;
    const s = (performance.now() - start.current) / 1000;
    const t = Math.min(1, Math.max(0, s / ROLL_S));
    const left = (1 - t) ** 2.2;
    const spin = new THREE.Quaternion().setFromAxisAngle(throwing.axis, throwing.turns * left);
    body.current.quaternion.copy(spin.multiply(target));
    // Three bounces, each lower than the one before
    const height = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.5 * 2.6;
    const px = x + (throwing.x - x) * left;
    const pz = from * 4.6 * left;
    body.current.position.set(px, 0.75 + height, pz);
    const after = s - ROLL_S;
    const pop = after > 0 ? Math.sin(Math.min(1, after / 0.32) * Math.PI) * (best ? 0.26 : 0.13) : 0;
    body.current.scale.setScalar(s <= 0 ? 0.001 : 1 + pop);
    if (shadow.current) {
      shadow.current.position.set(px, 0, pz - 0.1);
      shadow.current.scale.setScalar(1 + height * 0.35);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = s <= 0 ? 0 : 0.75 / (1 + height * 1.3);
    }
    const lit = Math.max(0, Math.min(1, after / 0.16));
    if (halo.current) (halo.current.material as THREE.MeshBasicMaterial).opacity = lit * (best ? 0.6 : 0.36) * (1 - Math.min(1, Math.max(0, after - 0.25)) * 0.55);
    const burst = Math.max(0, Math.min(1, after / 0.55));
    if (ring.current) {
      ring.current.scale.setScalar(0.5 + burst * (best ? 2.1 : 1.35));
      (ring.current.material as THREE.MeshBasicMaterial).opacity = after > 0 ? (1 - burst) * 0.9 : 0;
    }
    if (sparks.current) {
      sparks.current.visible = after > 0 && burst < 1;
      const reach = 1 - (1 - burst) ** 3;
      sparks.current.children.forEach((c, i) => {
        const p = throwing.sparks[i];
        const d = 0.6 + reach * p.v * (best ? 1.7 : 1);
        c.position.set(p.x * d, 0.2 + Math.sin(burst * Math.PI) * 0.6, p.z * d);
        c.scale.setScalar(p.size * (1 - burst) * (best ? 1.7 : 1));
      });
    }
  });

  const glow = best ? '#ffd76a' : skin.glow;
  return (
    <>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 2.5]} />
        <meshBasicMaterial map={soft} color="#000" transparent opacity={0} depthWrite={false} />
      </mesh>
      <group position={[x, 0.02, 0]}>
        {/* Pushed back so that, seen from the camera, it glows around the die and not under it */}
        <mesh ref={halo} position={[0, 0, -0.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[3.5, 3.5]} />
          <meshBasicMaterial map={soft} color={glow} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
        <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.86, 0.93, 56]} />
          <meshBasicMaterial color={glow} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
        <group ref={sparks} visible={false}>
          {throwing.sparks.map((_, i) => (
            <sprite key={i}>
              <spriteMaterial map={soft} color={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </sprite>
          ))}
        </group>
      </group>
      <group ref={body}>
        <mesh geometry={geometry} material={materials} />
      </group>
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
  const label = rollLabel(roll, roll.spell ? useCatalog.getState().cards[roll.spell] : undefined);
  const big = Math.min(roll.total, 14);
  return (
    <div className={`flex min-h-[90px] flex-col items-center px-10 py-2 transition-opacity duration-300 ${step > 0 ? 'bg-[radial-gradient(closest-side,rgb(5_7_18/0.9),transparent)]' : ''}`}>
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
