import { Footprints, Heart, Moon, Sword } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Card, CardInstance, TerrainPerk } from '../../shared/api/types';
import { attackLabel, PERK_LABEL, reachBadge, reachText } from '../../shared/game/board';
import { Reach, TerrainIcon } from '../../shared/ui/icons';

/** Small stat plates around a token, shared by the 2D and the 3D board. */
const TONE = {
  attack: 'from-[#c2412f] to-[#5e140f] text-[#ffeae2] ring-[#f0a58c]/70',
  boosted: 'from-[#e8a62b] to-[#7a4507] text-[#fff6d8] ring-[#ffe3a0]/90',
  hp: 'from-[#2f9b5c] to-[#0d4526] text-[#e9ffee] ring-[#a4e3b2]/70',
  low: 'from-[#e23c3c] to-[#6e0a18] text-white ring-[#ffb0a8]/90',
  reach: 'from-[#2f7fb8] to-[#0e3152] text-[#e6f6ff] ring-[#9fd8ff]/60',
  move: 'from-[#4b557c] to-[#1a2038] text-[#eef1ff] ring-[#b7c1e6]/50',
};

export function Plate({ tone, title, className = '', children }: { tone: keyof typeof TONE; title?: string; className?: string; children: ReactNode }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-[0.12em] whitespace-nowrap rounded-[0.35em] bg-gradient-to-b px-[0.32em] py-[0.12em] font-extrabold leading-none tabular-nums shadow-[0_1px_3px_rgb(0_0_0/0.9)] ring-1 [text-shadow:0_1px_1px_rgb(0_0_0/0.6)] ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const ICON = 'h-[0.85em] w-[0.85em] shrink-0';

export function AttackPlate({ unit, card, perk, className }: { unit: CardInstance; card: Card; perk?: TerrainPerk | null; className?: string }) {
  const boosted = unit.bonusDice.length > 0 || perk === 'attack';
  return (
    <Plate tone={boosted ? 'boosted' : 'attack'} title="Attack" className={className}>
      <Sword className={ICON} strokeWidth={2.8} aria-hidden />
      {attackLabel(card.unit!.attack, perk === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice)}
    </Plate>
  );
}

export function HpPlate({ unit, card, className }: { unit: CardInstance; card: Card; className?: string }) {
  return (
    <Plate tone={unit.hp <= card.unit!.hp / 3 ? 'low' : 'hp'} title="HP" className={className}>
      <Heart className={ICON} fill="currentColor" strokeWidth={0} aria-hidden />
      {unit.hp}
    </Plate>
  );
}

/** Attack reach, only when it is not plain melee. */
export function ReachPlate({ card, perk, className }: { card: Card; perk?: TerrainPerk | null; className?: string }) {
  const stats = card.unit!;
  const bonus = perk === 'range' && stats.range > 1 ? 1 : 0;
  if (!reachBadge(stats, bonus)) return null;
  return (
    <Plate tone="reach" title={reachText(stats, bonus)} className={className}>
      <Reach unit={stats} bonus={bonus} />
    </Plate>
  );
}

export function MovesPlate({ squares, className }: { squares: number; className?: string }) {
  return (
    <Plate tone="move" title="Squares left" className={className}>
      <Footprints className={ICON} strokeWidth={2.6} aria-hidden />
      {squares}
    </Plate>
  );
}

const DISC = 'grid h-[1.55em] w-[1.55em] place-items-center rounded-full bg-[#0b0f1f]/95 shadow-[0_1px_3px_rgb(0_0_0/0.9)] ring-1';

/** Summoning sickness */
export function AsleepDisc({ className = '' }: { className?: string }) {
  return (
    <span className={`${DISC} text-[#cdd6ff] ring-[#8f9bd6]/60 ${className}`} title="Just deployed: acts next turn">
      <Moon className="h-[0.95em] w-[0.95em]" fill="currentColor" strokeWidth={0} aria-hidden />
    </span>
  );
}

/** The unit stands on its home terrain and gets its perk */
export function PerkDisc({ card, perk, className = '' }: { card: Card; perk: TerrainPerk; className?: string }) {
  return (
    <span className={`${DISC} ring-[#c8d77a]/80 ${className}`} title={`On its terrain: ${PERK_LABEL[perk]}`}>
      <TerrainIcon type={card.unit!.terrain!.type} className="h-[1.05em] w-[1.05em]" />
    </span>
  );
}
