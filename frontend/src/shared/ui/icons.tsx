import {
  Anchor,
  ArrowBigUpDash,
  Axe,
  Ban,
  BowArrow,
  CircleDot,
  Flame,
  Footprints,
  Gem,
  Heart,
  HeartPulse,
  Layers,
  Lock,
  Mountain,
  Shield,
  Skull,
  Sparkles,
  Sword,
  Swords,
  TreePalm,
  TreePine,
  Users,
  Waves,
  Wheat,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { AbilityKind, Card, SpellEffect, Terrain, UnitStats } from '../api/types';
import { reachBadge } from '../game/board';
import type { RuleLine } from '../game/cardText';
import { type Realm, realmOf } from './theme';

/** Realm sigils (24×24): sun, drop, crescent, flame and leaf, and a cut diamond for colorless. Drawn for this game. */
export const SIGIL: Record<Realm, string> = {
  W: 'M12 7.6a4.4 4.4 0 1 1 0 8.8 4.4 4.4 0 0 1 0-8.8zM12 1.6l1.7 4.2h-3.4zM12 22.4l1.7-4.2h-3.4zM1.6 12l4.2-1.7v3.4zM22.4 12l-4.2-1.7v3.4zM4.6 4.6l4.2 1.8-2.4 2.4zM19.4 19.4l-4.2-1.8 2.4-2.4zM19.4 4.6l-1.8 4.2-2.4-2.4zM4.6 19.4l1.8-4.2 2.4 2.4z',
  U: 'M12 2c4.3 5.2 6.8 8.6 6.8 12.2a6.8 6.8 0 0 1-13.6 0C5.2 10.6 7.7 7.2 12 2zM8.3 13.4c-.5 3.2 1.5 5.3 4 5.5-1.7-1.1-2.7-2.8-2.6-5.2z',
  B: 'M15.8 2.6a9.7 9.7 0 1 0 5.7 13.6A8.2 8.2 0 0 1 15.8 2.6zM17.5 7.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  R: 'M12.6 1.8c.7 4.3 6.3 6.5 6.3 12.7a6.9 6.9 0 0 1-13.8 0c0-2.9 1.5-4.9 3-6.3.1 1.9.8 3 1.9 3.4-.3-3.7.6-7.1 2.6-9.8zM12.3 13c-1.7 1.5-2.6 2.7-2.6 4.3a2.5 2.5 0 0 0 5 0c0-1.6-1.2-2.4-2.4-4.3z',
  G: 'M20.8 3.2C9.2 3 3.2 8.4 4.4 17.4L2.8 20.6l1.6.9 1.7-3.1c8.9 1.1 14.9-4.6 14.7-15.2zM7 16.3c2.3-4 5.2-6.7 9.2-8.8-3.3 2.8-5.7 5.6-7.6 9.3z',
  C: 'M12 1.8L21.4 12 12 22.2 2.6 12zM12 6.4L6.9 12l5.1 5.6 5.1-5.6z',
};

export function Sigil({ color, className = '' }: { color: Realm; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d={SIGIL[color]} />
    </svg>
  );
}

export const TERRAIN_ICON: Record<Terrain, LucideIcon> = { plains: Wheat, forest: TreePine, sand: TreePalm, river: Waves, mountain: Mountain };
export const TERRAIN_COLOR: Record<Terrain, string> = { plains: '#c8d77a', forest: '#6fcf7a', sand: '#f0c573', river: '#6cc8ff', mountain: '#cfc6bb' };
export const SPELL_ICON: Record<SpellEffect, LucideIcon> = { damage: Flame, destroy: Skull, heal: Heart, empower: Swords, haste: Wind, shield: Shield, draw: Layers, disarm: Ban, root: Anchor, stun: Lock };
export const ABILITY_ICON: Record<AbilityKind, LucideIcon> = { heal: Heart, empower_attack: Swords, empower_move: ArrowBigUpDash, draw: Layers, shield: Shield, mend: HeartPulse, root: Anchor, disarm: Ban };
export const RULE_ICON: Record<RuleLine['id'], LucideIcon> = { spell: Sparkles, keyword: Zap, ability: Sparkles, aura: CircleDot, weapon: Axe, synergy: Users, draw: Layers, terrain: Mountain };

export function TerrainIcon({ type, className = '' }: { type: Terrain; className?: string }) {
  const Icon = TERRAIN_ICON[type];
  return <Icon className={className} style={{ color: TERRAIN_COLOR[type] }} strokeWidth={2.4} aria-hidden />;
}

/** Icon standing for what a card does on the board (type line). */
export function CardTypeIcon({ card, className = '' }: { card: Card; className?: string }) {
  if (card.type === 'land') return <Sigil color={realmOf(card)} className={className} />;
  const Icon = card.type === 'artifact' ? Gem : card.type === 'weapon' ? Axe : card.spell ? SPELL_ICON[card.spell.effect] : (card.unit?.range ?? 1) > 1 ? BowArrow : Sword;
  return <Icon className={className} strokeWidth={2.4} aria-hidden />;
}

/** Reach of a unit as icon + numbers ("2-3", "3" with a pattern mark), or nothing for plain melee. */
export function Reach({ unit, range = unit.range, className = '' }: { unit: UnitStats; range?: number; className?: string }) {
  const badge = reachBadge(unit, range);
  if (!badge) return null;
  const Icon = range > 1 ? BowArrow : Sword;
  return (
    <span className={`inline-flex items-center gap-[0.15em] ${className}`}>
      <Icon className="h-[1em] w-[1em]" strokeWidth={2.4} aria-hidden />
      {badge}
    </span>
  );
}

export { ArrowBigUpDash, Axe, BowArrow, Footprints, Gem, Heart, Mountain, Shield, Skull, Sparkles, Sword, Swords };
