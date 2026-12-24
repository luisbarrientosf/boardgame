import { useFrame } from '@react-three/fiber';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Card } from '../../../shared/api/types';
import { t } from '../../../shared/i18n';
import { Html } from './Html';
import { glowTexture } from './materials';
import { DamageNumber, realmGlow } from './Token3D';

/** Shards flying out with gravity, a flash light and an expanding ring. */
export function Explosion3D({ color, big, label, lethal }: { color: string; big?: boolean; label: string; lethal?: number | null }) {
  const count = big ? 34 : 18;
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
            className={`whitespace-nowrap font-display font-black tracking-[0.18em] text-white ${big ? 'text-3xl' : 'text-sm'}`}
            style={{ textShadow: `0 0 3px #000, 0 3px 6px #000, 0 0 20px ${color}` }}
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

export function DeathFx3D({ card, at, lethal, onDone }: { card: Card; at: THREE.Vector3; lethal: number | null; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 1600);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group position={at}>
      <Explosion3D color={realmGlow(card)} label={t('DESTROYED')} lethal={lethal} />
    </group>
  );
}

/** Tapered glowing arrow over the table: a tube that thickens towards a cone, with light running along it. */
export function ArcArrow3D({ from, to, color, ring = false, dashed = false }: { from: THREE.Vector3; to: THREE.Vector3; color: string; ring?: boolean; dashed?: boolean }) {
  const { geometry, tip, quat } = useMemo(() => {
    const a = from.clone().setY(from.y + 0.42);
    const b = to.clone().setY(to.y + 0.38);
    const d = a.distanceTo(b);
    const side = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(Math.min(1, 0.15 + d * 0.16));
    const mid = a.clone().lerp(b, 0.5).add(side).setY(0.7 + Math.min(1.3, d * 0.26));
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const SEG = 40;
    const RAD = 8;
    const body = new THREE.TubeGeometry(curve, SEG, 1, RAD, false);
    // Taper: scale every ring of the tube around the spine
    const p = body.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) {
      const c = curve.getPointAt(Math.min(1, (i / SEG) * 0.96));
      const spine = curve.getPointAt(i / SEG);
      const r = 0.025 + (i / SEG) * 0.055;
      for (let j = 0; j <= RAD; j++) {
        const k = i * (RAD + 1) + j;
        v.fromBufferAttribute(p, k).sub(spine).multiplyScalar(r).add(c);
        p.setXYZ(k, v.x, v.y, v.z);
      }
    }
    return { geometry: body, tip: b.clone().add(curve.getTangentAt(1).multiplyScalar(-0.12)), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(1)) };
  }, [from.x, from.y, from.z, to.x, to.y, to.z]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => geometry.dispose(), [geometry]);
  const ringRef = useRef<THREE.Mesh>(null);
  const flow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 1;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, dashed ? 'rgb(255 255 255 / 0.15)' : '#bbb');
    g.addColorStop(0.7, '#fff');
    g.addColorStop(1, dashed ? 'rgb(255 255 255 / 0.15)' : '#bbb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 1);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(5, 1);
    return t;
  }, [dashed]);
  useFrame(({ clock }) => {
    flow.offset.x = -clock.elapsedTime * 1.6;
    if (ringRef.current) ringRef.current.scale.setScalar(1 + 0.12 * Math.sin(clock.elapsedTime * 8));
  });
  return (
    <group>
      <mesh geometry={geometry} renderOrder={5}>
        <meshBasicMaterial map={flow} color={color} transparent opacity={0.95} toneMapped={false} />
      </mesh>
      <mesh position={tip} quaternion={quat} renderOrder={5}>
        <coneGeometry args={[0.18, 0.38, 20]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh ref={ringRef} position={[to.x, to.y + 0.06, to.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={ring ? [1.8, 1.8] : [1.2, 1.2]} />
        <meshBasicMaterial map={glowTexture} color={color} transparent opacity={ring ? 0.9 : 0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  );
}
