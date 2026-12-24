import { Anchor, Axe, Ban, Footprints, Heart, Moon, Sword, Swords, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Card, CardInstance } from '../../shared/api/types';
import { attackLabel, liveBonusDice, reachBadge } from '../../shared/game/board';
import { perkText, reachText, terrainName } from '../../shared/game/cardText';
import { t } from '../../shared/i18n';
import { Reach, TerrainIcon } from '../../shared/ui/icons';

/** Small stat plates around a token, shared by the 2D and the 3D board. */
const TONE = {
  attack: 'from-[#c2412f] to-[#5e140f] text-[#ffeae2] ring-[#f0a58c]/70',
  boosted: 'from-[#e8a62b] to-[#7a4507] text-[#fff6d8] ring-[#ffe3a0]/90',
  weak: 'from-[#6d5a8c] to-[#2a1c40] text-[#efe4ff] ring-[#c6a8f0]/70',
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

/** Creatures only: artifacts do not attack. */
export function AttackPlate({ unit, card, className }: { unit: CardInstance; card: Card; className?: string }) {
  if (card.type !== 'creature') return <span />;
  const dice = liveBonusDice(unit);
  const flat = unit.live?.attack ?? 0;
  const label = attackLabel(card.unit!.attack, dice, flat);
  // "2+d8" fills its half of the token by itself: the sword gives way, and longer ones shrink
  const long = label.length > 2;
  return (
    <Plate tone={flat < 0 ? 'weak' : flat > 0 || dice.length ? 'boosted' : 'attack'} title={t('Attack')} className={className}>
      {!long && <Sword className={ICON} strokeWidth={2.8} aria-hidden />}
      <span style={label.length > 4 ? { fontSize: `${Math.max(0.6, 4.4 / label.length)}em` } : undefined}>{label}</span>
    </Plate>
  );
}

export function HpPlate({ unit, card, className }: { unit: CardInstance; card: Card; className?: string }) {
  return (
    <Plate tone={unit.hp <= (unit.live?.maxHp ?? card.unit!.hp) / 3 ? 'low' : 'hp'} title={t('HP')} className={className}>
      <Heart className={ICON} fill="currentColor" strokeWidth={0} aria-hidden />
      {unit.hp}
    </Plate>
  );
}

/** Attack reach, only when it is not plain melee. */
export function ReachPlate({ unit, card, className }: { unit: CardInstance; card: Card; className?: string }) {
  const range = unit.live?.range ?? card.unit!.range;
  if (card.type !== 'creature' || !reachBadge(card.unit!, range)) return null;
  return (
    <Plate tone="reach" title={`${t('Range')}: ${reachText(card.unit!, range)}`} className={className}>
      <Reach unit={card.unit!} range={range} />
    </Plate>
  );
}

export function MovesPlate({ squares, className }: { squares: number; className?: string }) {
  return (
    <Plate tone="move" title={t('Movement left')} className={className}>
      <Footprints className={ICON} strokeWidth={2.6} aria-hidden />
      {squares}
    </Plate>
  );
}

const DISC = 'grid h-[1.55em] w-[1.55em] place-items-center rounded-full bg-[#0b0f1f]/95 shadow-[0_1px_3px_rgb(0_0_0/0.9)] ring-1';

function Disc({ icon: Icon, title, tone, fill }: { icon: LucideIcon; title: string; tone: string; fill?: boolean }) {
  return (
    <span className={`${DISC} ${tone}`} title={title}>
      <Icon className="h-[0.95em] w-[0.95em]" {...(fill ? { fill: 'currentColor', strokeWidth: 0 } : { strokeWidth: 2.6 })} aria-hidden />
    </span>
  );
}

/** Just deployed, rooted, disarmed or about to attack */
export function StatusDiscs({ unit, declared, className = '' }: { unit: CardInstance; declared?: boolean; className?: string }) {
  const asleep = unit.summoningSick && !unit.live?.keywords.length && unit.live?.range !== 0;
  if (!asleep && !unit.rooted && !unit.disarmed && !declared) return null;
  return (
    <span className={`flex gap-[0.15em] ${className}`}>
      {asleep && <Disc icon={Moon} fill title={t('Just deployed: acts next turn')} tone="text-[#cdd6ff] ring-[#8f9bd6]/60" />}
      {unit.rooted && <Disc icon={Anchor} title={t('Rooted: cannot move')} tone="text-[#d9b8ff] ring-[#b98cff]/80" />}
      {unit.disarmed && <Disc icon={Ban} title={t('Disarmed: its attacks are cancelled')} tone="text-[#ffb3d1] ring-[#ff7fae]/80" />}
      {declared && <Disc icon={Swords} title={t('Attack declared')} tone="text-[#ffd3cb] ring-[#ff5d55]/90 bg-[#6b130c]/95" />}
    </span>
  );
}

/** Left edge: the terrain perk it is enjoying and the weapon it carries */
export function GearDiscs({ unit, card, cards, className = '' }: { unit: CardInstance; card: Card; cards: Record<string, Card>; className?: string }) {
  const perk = unit.live?.perk;
  const home = card.unit?.terrain;
  if (!(perk && home) && !unit.weapon) return null;
  return (
    <span className={`flex flex-col gap-[0.15em] ${className}`}>
      {perk && home && (
        <span className={`${DISC} ring-[#c8d77a]/80`} title={`${terrainName(home.type)}: ${perkText(perk)}`}>
          <TerrainIcon type={home.type} className="h-[1.05em] w-[1.05em]" />
        </span>
      )}
      {unit.weapon && <Disc icon={Axe} title={cards[unit.weapon.code]?.name ?? t('Weapon')} tone="text-[#ffd9a0] ring-[#ecc877]/90" />}
    </span>
  );
}
