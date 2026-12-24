import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { t } from '../../../shared/i18n';
import { Explosion3D } from './effects';
import { Html } from './Html';
import { glowTexture, TEAM } from './materials';
import { DamageNumber, HpBar3D } from './Token3D';

const NEXUS_MAX = 25;
/** It stands inside its square without covering its neighbours */
const NEXUS_SCALE = 0.76;

/** Hexagonal crystal obelisk: a prism with long points */
const crystalGeometry = (() => {
  const g = new THREE.LatheGeometry(
    [
      [0, -0.62],
      [0.2, -0.24],
      [0.23, 0.2],
      [0, 0.72],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    6,
  ).toNonIndexed();
  g.computeVertexNormals();
  return g;
})();

export function Nexus3D({ at, hp, mine, destroyed }: { at: THREE.Vector3; hp: number; mine: boolean; destroyed: boolean }) {
  const crystal = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const orbit = useRef<THREE.Group>(null);
  const mat = useRef<THREE.MeshPhysicalMaterial>(null);
  const aura = useRef<THREE.SpriteMaterial>(null);
  const prev = useRef(hp);
  const [hits, setHits] = useState<{ id: number; amount: number }[]>([]);
  const shakeUntil = useRef(0);
  const team = mine ? TEAM.ally : TEAM.foe;
  const shards = useMemo(() => Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * Math.PI * 2, y: 0.55 + (i % 3) * 0.22, s: 0.05 + (i % 2) * 0.025 })), []);
  useEffect(() => {
    const dmg = prev.current - hp;
    prev.current = hp;
    if (dmg > 0) {
      const id = Date.now() + Math.random();
      setHits((h) => [...h, { id, amount: dmg }]);
      shakeUntil.current = performance.now() + 450;
      if (mat.current) mat.current.emissiveIntensity = 4;
      setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 1500);
    }
  }, [hp]);
  // A weak Nexus flickers
  const weak = hp <= NEXUS_MAX / 4;
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const now = performance.now();
    if (crystal.current) {
      const shake = now < shakeUntil.current ? Math.sin(now / 16) * 0.08 : 0;
      crystal.current.rotation.y = t * 0.5;
      crystal.current.position.set(shake, 0.92 + Math.sin(t * 1.6) * 0.05, 0);
    }
    if (rings.current) {
      rings.current.children[0].rotation.set(Math.PI / 2 + Math.sin(t * 0.9) * 0.3, 0, t * 0.8);
      rings.current.children[1].rotation.set(Math.PI / 2 - 0.45, Math.cos(t * 0.7) * 0.3, -t * 0.6);
    }
    if (orbit.current) orbit.current.rotation.y = -t * 0.9;
    const base = weak ? 0.5 + Math.abs(Math.sin(t * 7)) * 0.9 : 0.85;
    if (mat.current) mat.current.emissiveIntensity += (base - mat.current.emissiveIntensity) * Math.min(1, dt * 3);
    if (aura.current) aura.current.opacity = 0.3 + Math.sin(t * 2.2) * 0.08;
  });
  return (
    <group position={at} scale={NEXUS_SCALE}>
      {/* Stepped stone pedestal with a glowing rune ring */}
      {[
        [0.5, 0.54, 0.09, 0.045],
        [0.4, 0.45, 0.1, 0.14],
        [0.27, 0.34, 0.12, 0.25],
      ].map(([a, b, h, y]) => (
        <mesh key={y} position={[0, y, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[a, b, h, 8]} />
          <meshStandardMaterial color="#565264" roughness={0.75} flatShading />
        </mesh>
      ))}
      <mesh position={[0, 0.093, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.485, 8]} />
        <meshBasicMaterial color={team.glow} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[2.6, 2.6]} />
        <meshBasicMaterial map={glowTexture} color={team.glow} transparent opacity={0.32} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {!destroyed && (
        <>
          <group ref={crystal}>
            <mesh geometry={crystalGeometry} castShadow>
              <meshPhysicalMaterial ref={mat} color={mine ? '#3aa8f0' : '#f0483a'} emissive={mine ? '#0f62b8' : '#b01710'} emissiveIntensity={0.85} roughness={0.08} metalness={0.1} clearcoat={1} flatShading transparent opacity={0.94} envMapIntensity={1.1} />
            </mesh>
          </group>
          <group ref={rings} position={[0, 0.92, 0]}>
            {[0.4, 0.47].map((r) => (
              <mesh key={r}>
                <torusGeometry args={[r, 0.016, 8, 48]} />
                <meshStandardMaterial color={mine ? '#f0c56a' : '#5a5560'} emissive={mine ? '#7a5210' : '#4d0f0a'} metalness={1} roughness={0.25} />
              </mesh>
            ))}
          </group>
          <group ref={orbit}>
            {shards.map((s) => (
              <mesh key={s.a} position={[Math.cos(s.a) * 0.42, s.y, Math.sin(s.a) * 0.42]} rotation={[0.4, s.a, 0.3]}>
                <octahedronGeometry args={[s.s]} />
                <meshStandardMaterial color={team.glow} emissive={team.glow} emissiveIntensity={1.2} toneMapped={false} />
              </mesh>
            ))}
          </group>
          <sprite position={[0, 0.95, 0]} scale={[2.1, 2.5, 1]} raycast={() => null}>
            <spriteMaterial ref={aura} map={glowTexture} color={team.glow} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </>
      )}
      <pointLight position={[0, 1, 0]} intensity={destroyed ? 0 : 3} color={team.glow} distance={3.6} />
      <HpBar3D hp={hp} max={NEXUS_MAX} y={0.16} z={0.62} width={0.9} />
      <Html position={[0, 0.3, 0.6]} center zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
        <span className={`block rounded-md bg-gradient-to-b px-2 py-0.5 font-display text-[15px] font-black leading-none text-white shadow-[0_2px_4px_rgb(0_0_0/0.9)] ring-1 ${mine ? 'from-[#2f7fb8] to-[#0e3152] ring-[#9fd8ff]/80' : 'from-[#c2412f] to-[#5e140f] ring-[#f0a58c]/80'}`}>{hp}</span>
      </Html>
      {hits.map((h) => (
        <Html key={h.id} position={[0, 1.2, 0]} center zIndexRange={[60, 50]} style={{ pointerEvents: 'none' }}>
          <DamageNumber amount={h.amount} />
        </Html>
      ))}
      {destroyed && <Explosion3D color={team.glow} big label={t('NEXUS DESTROYED')} />}
    </group>
  );
}
