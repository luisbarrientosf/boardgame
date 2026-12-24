import { Billboard } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Card, CardInstance } from '../../../shared/api/types';
import { useCatalog } from '../../../shared/store/catalog';
import { COLOR_META, realmOf } from '../../../shared/ui/theme';
import { AttackPlate, GearDiscs, HpPlate, MovesPlate, ReachPlate, StatusDiscs } from '../badges';
import { Html } from './Html';
import { artTexture, glowTexture, TEAM } from './materials';

export function HpBar3D({ hp, max, y, z = 0, width = 0.7 }: { hp: number; max: number; y: number; z?: number; width?: number }) {
  const pct = Math.max(0, Math.min(1, hp / max));
  const fill = useRef<THREE.Mesh>(null);
  const shown = useRef(pct);
  useFrame((_, dt) => {
    shown.current += (pct - shown.current) * Math.min(1, dt * 8);
    if (fill.current) {
      fill.current.scale.x = Math.max(0.001, shown.current);
      fill.current.position.x = (-(1 - shown.current) * width) / 2;
    }
  });
  const color = pct > 0.6 ? '#5fdc8b' : pct > 0.3 ? '#ffc14d' : '#ff4a3d';
  return (
    <Billboard position={[0, y, z]}>
      <mesh>
        <planeGeometry args={[width + 0.07, 0.14]} />
        <meshBasicMaterial color="#05070f" toneMapped={false} />
      </mesh>
      <mesh ref={fill} position={[0, 0, 0.002]}>
        <planeGeometry args={[width, 0.08]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </Billboard>
  );
}

/** Coin profile: wide foot, waist and a raised lip that holds the painting */
const coinGeometry = new THREE.LatheGeometry(
  [
    [0, 0],
    [0.44, 0],
    [0.455, 0.03],
    [0.42, 0.07],
    [0.41, 0.15],
    [0.445, 0.19],
    [0.445, 0.225],
    [0.42, 0.24],
    [0.385, 0.215],
    [0, 0.215],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  48,
);

/** Artifacts stand on a cut octagonal stone instead of a coin */
const stoneGeometry = (() => {
  const g = new THREE.CylinderGeometry(0.41, 0.47, 0.215, 8);
  g.rotateY(Math.PI / 8);
  g.translate(0, 0.1075, 0);
  return g;
})();

/** Translucent pulsing bubble around a shielded token. */
function ShieldBubble() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.03);
  });
  return (
    <mesh ref={ref} position={[0, 0.05, 0]} raycast={() => null}>
      <sphereGeometry args={[0.56, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshPhysicalMaterial color="#9beaff" emissive="#33c8ff" emissiveIntensity={0.7} transparent opacity={0.3} roughness={0.05} clearcoat={1} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

const LUNGE_MS = 600;

export interface Token3DProps {
  unit: CardInstance;
  card: Card;
  mine: boolean;
  ready: boolean;
  /** Movement left to show */
  moves?: number;
  at: THREE.Vector3;
  dimmed: boolean;
  hovered: boolean;
  lunge: { seq: number; dir: THREE.Vector3 } | null;
  /** Held by the opponent right now: raised off the table */
  lifted?: boolean;
  /** Your unit has nothing left to do this turn: drawn dull */
  spent?: boolean;
  /** It has announced an attack */
  declared?: boolean;
  onHover: (h: boolean) => void;
  onPress?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: () => void;
}

export function Token3D({ unit, card, mine, ready, moves = 0, at, dimmed, hovered, lunge, lifted, spent, declared, onHover, onPress, onClick }: Token3DProps) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const flash = useRef<THREE.MeshBasicMaterial>(null);
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const cards = useCatalog((s) => s.cards);
  const artifact = card.type === 'artifact';
  const art = useMemo(() => artTexture(card), [card]);
  const team = mine ? TEAM.ally : TEAM.foe;

  // Damage: shake + red flash + floating number scaled by the damage
  const prevHp = useRef(unit.hp);
  const [hits, setHits] = useState<{ id: number; amount: number }[]>([]);
  const shakeUntil = useRef(0);
  const shakeAmp = useRef(0);
  useEffect(() => {
    const dmg = prevHp.current - unit.hp;
    prevHp.current = unit.hp;
    if (dmg > 0) {
      const id = Date.now() + Math.random();
      setHits((h) => [...h, { id, amount: dmg }]);
      shakeUntil.current = performance.now() + 420;
      shakeAmp.current = Math.min(0.06 + dmg * 0.015, 0.2);
      if (flash.current) flash.current.opacity = 0.85;
      setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 1500);
    }
  }, [unit.hp]);

  const lungeStart = useRef(0);
  useEffect(() => {
    if (lunge) lungeStart.current = performance.now();
  }, [lunge?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deploying: the coin falls from above and lands
  const born = useRef<number | null>(null);
  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const now = performance.now();
    if (born.current === null) {
      born.current = now;
      g.position.copy(at);
    }
    const age = (now - born.current) / 420;
    const flat = Math.hypot(at.x - g.position.x, at.z - g.position.z);
    g.position.lerp(at, Math.min(1, dt * 9));
    // Hop while travelling between squares
    const hop = Math.min(0.35, flat * 0.4);
    g.scale.setScalar(Math.min(1, 0.4 + age));
    if (body.current) {
      const shaking = now < shakeUntil.current ? Math.sin(now / 18) * shakeAmp.current * ((shakeUntil.current - now) / 420) : 0;
      let lx = 0;
      let lz = 0;
      let ly = 0;
      const lt = (now - lungeStart.current) / LUNGE_MS;
      if (lunge && lt < 1) {
        // Pulls back, hits at 55% (when the damage shows) and returns
        const k = lt < 0.3 ? -0.3 * Math.sin((lt / 0.3) * (Math.PI / 2)) : lt < 0.55 ? -0.3 + 1.3 * ((lt - 0.3) / 0.25) ** 2 : 1 - (lt - 0.55) / 0.45;
        lx = lunge.dir.x * k * 0.55;
        lz = lunge.dir.z * k * 0.55;
        ly = Math.max(0, Math.sin(lt * Math.PI)) * 0.25;
      }
      const fall = age < 1 ? (1 - age) ** 2 * 1.6 : 0;
      const rest = lifted ? 0.42 + Math.sin(now / 160) * 0.04 : hovered ? 0.09 : ready ? 0.045 : 0;
      body.current.position.set(shaking + lx, rest + ly + hop + fall, lz);
    }
    if (halo.current) halo.current.opacity = ready ? 0.65 + Math.sin(clock.elapsedTime * 4) * 0.25 : 0.4;
    if (flash.current && flash.current.opacity > 0) flash.current.opacity = Math.max(0, flash.current.opacity - dt * 2);
  });

  const fade = dimmed ? 0.35 : 1;
  const metal = ready ? '#ffdf94' : team.rim;
  return (
    <group ref={group}>
      {/* Light on the ground: team colour, or gold while it can act */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={ready ? [1.7, 1.7] : [1.35, 1.35]} />
        <meshBasicMaterial ref={halo} map={glowTexture} color={ready ? '#ffcf66' : team.glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <group
        ref={body}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(true);
        }}
        onPointerOut={() => onHover(false)}
        onPointerDown={onPress}
        onClick={(e) => {
          e.stopPropagation();
          onClick?.();
        }}
      >
        {/* Its whole square answers to the pointer: on a phone the coin alone is smaller than a finger */}
        <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial visible={false} />
        </mesh>
        <mesh geometry={artifact ? stoneGeometry : coinGeometry} castShadow receiveShadow>
          <meshStandardMaterial color={spent ? (mine ? '#2c6c98' : '#93302a') : metal} emissive={ready ? '#c98a1f' : team.dark} emissiveIntensity={ready ? 0.45 : 0.25} roughness={artifact ? 0.6 : 0.28} metalness={artifact ? 0.45 : 0.95} flatShading={artifact} transparent={dimmed} opacity={fade} envMapIntensity={spent ? 0.4 : 1.3} />
        </mesh>
        {/* The painting, facing up and upright from the camera */}
        <mesh position={[0, 0.222, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.392, 48]} />
          <meshBasicMaterial map={art} color={spent ? '#8b909c' : '#ffffff'} transparent={dimmed} opacity={fade} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.245, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <circleGeometry args={[0.43, 40]} />
          <meshBasicMaterial ref={flash} color="#ff3a2a" transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
        {!dimmed && <HpBar3D hp={unit.hp} max={unit.live?.maxHp ?? card.unit!.hp} y={0.1} z={0.5} />}
        {unit.shielded && <ShieldBubble />}
        {/* Attack and HP numbers on top of the token, the rest at its foot */}
        {/* Their size follows the squares on screen (--cell, set by the board) */}
        <Html position={[0, 0.3, -0.3]} center zIndexRange={[12, 2]} style={{ pointerEvents: 'none' }}>
          <span className={`flex w-[calc(var(--cell)*0.84)] justify-between text-[calc(var(--cell)*0.155)] ${dimmed ? 'opacity-30' : ''}`}>
            <AttackPlate unit={unit} card={card} />
            <HpPlate unit={unit} card={card} />
          </span>
        </Html>
        <Html position={[0, 0.06, 0.4]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <span className={`flex w-[calc(var(--cell)*0.9)] items-end justify-between text-[calc(var(--cell)*0.14)] ${dimmed ? 'opacity-30' : ''}`}>
            <span className="flex flex-col items-start gap-0.5">
              <GearDiscs unit={unit} card={card} cards={cards} />
              <ReachPlate unit={unit} card={card} />
            </span>
            <span className="flex flex-col items-end gap-0.5">
              <StatusDiscs unit={unit} declared={declared} />
              {moves > 0 && <MovesPlate squares={moves} />}
            </span>
          </span>
        </Html>
      </group>
      {hits.map((h) => (
        <Html key={h.id} position={[0, 0.9, 0]} center zIndexRange={[60, 50]} style={{ pointerEvents: 'none' }}>
          <DamageNumber amount={h.amount} />
        </Html>
      ))}
    </group>
  );
}

export function DamageNumber({ amount, lethal }: { amount: number; lethal?: boolean }) {
  const big = Math.min(amount, 12);
  const color = lethal || big >= 7 ? '#ffd166' : big >= 4 ? '#ff9b4a' : '#ff6b5e';
  return (
    <motion.span
      className="block whitespace-nowrap font-display font-black"
      style={{ fontSize: `${1.5 + big * 0.13}rem`, color, textShadow: `0 0 2px #000, 0 2px 0 #1a0505, 0 3px 6px #000, 0 0 16px ${color}` }}
      initial={{ opacity: 0, scale: 0.4, y: 0 }}
      animate={{ opacity: [0, 1, 1, 0], scale: [0.4, 1.5 + big * 0.1, 1.1, 1], y: [0, -14 - big * 2, -28 - big * 3, -44 - big * 4] }}
      transition={{ duration: 1.3, times: [0, 0.15, 0.6, 1] }}
    >
      -{amount}
    </motion.span>
  );
}

/** Where a unit will land (or strike): a translucent, floating copy of its coin. */
export function GhostToken({ card, at, attack }: { card: Card; at: THREE.Vector3; attack: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const art = useMemo(() => artTexture(card), [card]);
  const first = useRef(true);
  useFrame(({ clock }, dt) => {
    if (!ref.current) return;
    const target = at.clone().setY(at.y + (attack ? 0.5 : 0.08 + Math.sin(clock.elapsedTime * 5) * 0.04));
    if (first.current) {
      ref.current.position.copy(target);
      first.current = false;
    }
    ref.current.position.lerp(target, Math.min(1, dt * 16));
  });
  const color = attack ? '#ff8f7a' : '#ffe6a8';
  return (
    <group ref={ref}>
      <mesh geometry={coinGeometry}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} metalness={0.6} roughness={0.3} transparent opacity={0.6} />
      </mesh>
      <mesh position={[0, 0.222, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.392, 48]} />
        <meshBasicMaterial map={art} transparent opacity={0.85} toneMapped={false} />
      </mesh>
    </group>
  );
}

export const realmGlow = (card: Card) => COLOR_META[realmOf(card)].glow;
