import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { dieMaterials, dieModel } from '../../shared/dice/die';
import type { DiceLook } from '../../shared/dice/skins';
import { DiceLights } from '../play/DiceOverlay';

const DICE = [
  { sides: 4, x: -2.75 },
  { sides: 6, x: -0.95 },
  { sides: 8, x: 0.95 },
  { sides: 2, x: 2.75 },
];
const THROW_S = 1.1;

/** The four dice of the game in the chosen skin: they turn slowly and tumble on every `throws`. */
export default function DicePreview({ look, throws }: { look: DiceLook; throws: number }) {
  return (
    <Canvas camera={{ position: [0, 0.4, 9], fov: 26 }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
      <DiceLights side="#8fc4ff" />
      <Fit>
        {DICE.map((d, i) => (
          <Turning key={d.sides} look={look} sides={d.sides} x={d.x} index={i} throws={throws} />
        ))}
      </Fit>
    </Canvas>
  );
}

/** Keeps the row inside the canvas on narrow screens */
function Fit({ children }: { children: React.ReactNode }) {
  const width = useThree((s) => s.viewport.width);
  return <group scale={Math.min(1, width / 7.4)}>{children}</group>;
}

function Turning({ look, sides, x, index, throws }: { look: DiceLook; sides: number; x: number; index: number; throws: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const { geometry, facing } = dieModel(sides);
  const thrown = useRef<{ at: number; value: number } | null>(null);
  const first = useRef(throws);
  useEffect(() => {
    if (throws !== first.current) thrown.current = { at: performance.now() + index * 70, value: Math.floor(Math.random() * facing.length) };
  }, [throws, index, facing]);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const now = performance.now();
    const time = clock.elapsedTime;
    const { at, value } = thrown.current ?? { at: 0, value: sides === 2 ? 1 : facing.length - 1 };
    const t = Math.min(1, Math.max(0, (now - at) / 1000 / THROW_S));
    const left = (1 - t) ** 2.4;
    // Swings around the winning face, so it can always be read
    const sway = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.34 + Math.sin(time * 0.7 + index) * 0.16, Math.sin(time * 0.55 + index * 1.7) * 0.55, 0));
    const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0.5 - index * 0.35, 0.3).normalize(), left * Math.PI * 7);
    mesh.current.quaternion.copy(spin).multiply(sway).multiply(facing[value]);
    mesh.current.position.set(x, Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.4 * 1.5 + Math.sin(time * 1.1 + index) * 0.05, 0);
  });
  return <mesh ref={mesh} geometry={geometry} material={dieMaterials(look, sides)} />;
}
