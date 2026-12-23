import { Footprints, Heart, Shield, Sparkles, Sword } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, type ReactNode } from 'react';
import type { Card, CardInstance, Terrain, TerrainPerk } from '../../shared/api/types';
import { ABILITY_LABEL, attackRange, FEET_PER_SQUARE, formatDice, PERK_LABEL, reachText, TERRAIN_COST, TERRAIN_META } from '../../shared/game/board';
import { BowArrow, TerrainIcon } from '../../shared/ui/icons';
import { ManaCost } from '../../shared/ui/ManaCost';

export const SQUARE_TIP_DELAY_MS = 550;

const TERRAIN_NOTE: Record<Terrain, string> = {
  plains: 'Open ground. Normal movement.',
  forest: 'Dense trees slow most units down.',
  sand: 'Loose sand slows most units down.',
  river: 'Wading across slows most units down.',
  mountain: 'Steep rock: the slowest terrain.',
};

const BOX = 'pointer-events-none z-50 rounded-lg bg-[#0b0f1d]/95 p-3 text-left text-[0.82rem] leading-snug text-parchment shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.8),0_14px_30px_rgb(0_0_0/0.8)]';
const ICON = 'mt-[0.18em] h-[0.95em] w-[0.95em] shrink-0';

const Row = ({ icon, className = '', children }: { icon: ReactNode; className?: string; children: ReactNode }) => (
  <p className={`flex gap-1.5 ${className}`}>
    {icon}
    <span>{children}</span>
  </p>
);

/** Info about a board square: terrain, movement cost, which units are at home there, deploy zone. */
export function SquareTooltip({ terrain, zone, cards, position }: { terrain: Terrain; zone: 'mine' | 'foe' | null; cards: Record<string, Card>; position: string }) {
  const natives = useMemo(() => Object.values(cards).filter((c) => c.unit?.terrain?.type === terrain), [cards, terrain]);
  const perks = [...new Set(natives.map((c) => c.unit!.terrain!.perk))];
  const cost = TERRAIN_COST[terrain];
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={`${BOX} w-60 ${position}`}>
      <p className="flex items-center gap-1.5 font-display text-[0.95rem] font-bold text-gold">
        <TerrainIcon type={terrain} className="h-[1.1em] w-[1.1em]" />
        {TERRAIN_META[terrain].label}
      </p>
      <p className="text-mist">{TERRAIN_NOTE[terrain]}</p>
      <Row icon={<Footprints className={ICON} aria-hidden />} className="mt-1.5">
        Costs {cost} square{cost > 1 ? 's' : ''} of movement to enter
      </Row>
      {natives.length > 0 && (
        <p className="mt-1.5 text-[#d5e58f]">
          Native units pay 1 and get {perks.map((p) => PERK_LABEL[p]).join(' / ')} here
          <span className="block text-mist/80">
            {natives.length} cards, e.g. {natives.slice(0, 3).map((c) => c.name).join(', ')}
          </span>
        </p>
      )}
      {zone && <p className={`mt-1.5 font-bold ${zone === 'mine' ? 'text-ally' : 'text-foe'}`}>{zone === 'mine' ? 'Your deploy zone' : 'Enemy deploy zone'}</p>}
    </motion.div>
  );
}

/** `position` replaces the default above/below placement classes (used by the 3D board). */
export function UnitTooltip({ unit, card, mine, below, position, perk }: { unit: CardInstance; card: Card; mine: boolean; below: boolean; position?: string; perk?: TerrainPerk | null }) {
  const s = card.unit!;
  const extra = perk === 'attack' ? [...unit.bonusDice, { count: 1, sides: 4 }] : unit.bonusDice;
  const [min, max] = attackRange(s.attack, extra);
  const bonus = extra.map((d) => `+${d.count}d${d.sides}`).join('');
  return (
    <motion.div
      initial={{ opacity: 0, y: below ? -4 : 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25, duration: 0.15 }}
      className={`${BOX} w-56 ${position ?? `absolute left-1/2 -translate-x-1/2 ${below ? 'top-full mt-2' : 'bottom-full mb-2'}`}`}
    >
      <p className={`font-display text-[0.95rem] font-bold ${mine ? 'text-ally' : 'text-foe'}`}>{card.name}</p>
      <Row icon={<Sword className={`${ICON} text-[#ff8f7a]`} aria-hidden />} className="mt-1">
        {formatDice(s.attack)}
        {bonus && <span className="text-gold">{bonus}</span>} <span className="text-mist">({min}–{max} damage)</span>
      </Row>
      <Row icon={<BowArrow className={`${ICON} text-[#8fd6ff]`} aria-hidden />}>{reachText(s, perk === 'range' && s.range > 1 ? 1 : 0)}</Row>
      <Row icon={<Footprints className={`${ICON} text-[#b7c1e6]`} aria-hidden />}>
        {s.speed} ft{mine && !unit.summoningSick ? <span className="text-mist"> · {unit.movesLeft * FEET_PER_SQUARE} ft left</span> : null}
      </Row>
      <Row icon={<Heart className={`${ICON} text-[#7fe0a0]`} fill="currentColor" aria-hidden />}>
        {unit.hp} of {s.hp} HP
      </Row>
      {s.ability && (
        <Row icon={<Sparkles className={`${ICON} text-gold`} aria-hidden />} className="mt-1 text-[#f6e3b4]">
          {ABILITY_LABEL[s.ability.kind]} {formatDice(s.ability.dice)} <span className="inline-flex translate-y-[0.15em]"><ManaCost cost={s.ability.cost} s="em" /></span>
          {unit.abilityUsed ? <span className="text-mist"> used</span> : null}
        </Row>
      )}
      {s.terrain && (
        <Row icon={<TerrainIcon type={s.terrain.type} className={ICON} />} className={perk ? 'text-[#d5e58f]' : 'text-mist'}>
          {TERRAIN_META[s.terrain.type].label}: {PERK_LABEL[s.terrain.perk]}
          {perk ? ' (active)' : ''}
        </Row>
      )}
      {unit.shielded && <Row icon={<Shield className={ICON} aria-hidden />} className="text-[#a8f0ff]">Shielded until its next turn</Row>}
      {unit.summoningSick && <p className="mt-1 text-mist">Just deployed: acts next turn</p>}
      {!unit.summoningSick && unit.attacked && <p className="mt-1 text-mist">Already attacked this turn</p>}
    </motion.div>
  );
}
