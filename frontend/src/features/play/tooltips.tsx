import { Footprints, Heart, Shield, Sword } from 'lucide-react';
import { motion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Card, CardInstance, GameView, Square, StatSource, Terrain } from '../../shared/api/types';
import { attackLabel, liveBonusDice, rangeText, TERRAIN_COST, terrainAt, unitDamage } from '../../shared/game/board';
import { bonusText, cardRules, perkText, reachText, terrainName, typeLine } from '../../shared/game/cardText';
import { t } from '../../shared/i18n';
import { Axe, BowArrow, RULE_ICON, TerrainIcon } from '../../shared/ui/icons';
import { ManaCost } from '../../shared/ui/ManaCost';
import { spot } from './fx/spot';

export const SQUARE_TIP_DELAY_MS = 550;

const TERRAIN_NOTE: Record<Terrain, string> = {
  plains: 'Open ground. Normal movement.',
  forest: 'Dense trees slow most units down.',
  sand: 'Loose sand slows most units down.',
  river: 'Wading across slows most units down.',
  mountain: 'Steep rock: the slowest terrain.',
};

const ICON = 'mt-[0.18em] h-[0.95em] w-[0.95em] shrink-0';
const MARGIN = 10;

const Row = ({ icon, className = '', children }: { icon: ReactNode; className?: string; children: ReactNode }) => (
  <p className={`flex gap-1.5 ${className}`}>
    {icon}
    <span className="min-w-0">{children}</span>
  </p>
);

/** A tooltip next to a square of either board: over everything else on the table and always inside the screen. */
function FloatingTip({ at, width, children }: { at: Square; width: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    const s = spot(at);
    if (!box || !s) return;
    const right = s.x + s.size * 0.62 + box.width + MARGIN <= window.innerWidth;
    setPos({
      x: right ? s.x + s.size * 0.62 : Math.max(MARGIN, s.x - s.size * 0.62 - box.width),
      y: Math.max(MARGIN, Math.min(window.innerHeight - box.height - MARGIN, s.y - box.height / 2)),
    });
  }, [at.x, at.y, children]);
  return createPortal(
    <div ref={ref} data-board-tip className={`pointer-events-none fixed left-0 top-0 z-[90] ${width}`} style={{ transform: `translate(${pos?.x ?? 0}px, ${pos?.y ?? 0}px)`, visibility: pos ? 'visible' : 'hidden' }}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.14 }}
        className="rounded-lg bg-[#0b0f1d]/[0.97] p-3 text-left text-[0.84rem] leading-snug text-parchment shadow-[0_0_0_1px_#05070e,0_0_0_2px_rgb(156_116_51/0.8),0_14px_30px_rgb(0_0_0/0.8)]"
      >
        {children}
      </motion.div>
    </div>,
    document.body,
  );
}

/** Info about a board square: terrain, movement cost, which units are at home there, deploy zone. */
export function SquareTooltip({ game, at, zone, cards }: { game: GameView; at: Square; zone: 'mine' | 'foe' | null; cards: Record<string, Card> }) {
  const terrain = terrainAt(game.terrain, at);
  const natives = useMemo(() => Object.values(cards).filter((c) => c.unit?.terrain?.type === terrain), [cards, terrain]);
  const perks = [...new Set(natives.map((c) => c.unit!.terrain!.perk))];
  return (
    <FloatingTip at={at} width="w-64">
      <p className="flex items-center gap-1.5 font-display text-[0.95rem] font-bold text-gold">
        <TerrainIcon type={terrain} className="h-[1.1em] w-[1.1em]" />
        {terrainName(terrain)}
      </p>
      <p className="text-mist">{t(TERRAIN_NOTE[terrain])}</p>
      <Row icon={<Footprints className={ICON} aria-hidden />} className="mt-1.5">
        {t('Entering costs {n} movement', { n: TERRAIN_COST[terrain] })}
      </Row>
      {natives.length > 0 && (
        <p className="mt-1.5 text-[#d5e58f]">
          {t('Its natives pay 1 and get: {perks}', { perks: perks.map(perkText).join(' / ') })}
          <span className="block text-mist/80">{t('{n} cards, e.g. {names}', { n: natives.length, names: natives.slice(0, 3).map((c) => c.name).join(', ') })}</span>
        </p>
      )}
      {zone && <p className={`mt-1.5 font-bold ${zone === 'mine' ? 'text-ally' : 'text-foe'}`}>{t(zone === 'mine' ? 'Your deploy zone' : 'Enemy deploy zone')}</p>}
    </FloatingTip>
  );
}

/** One line per card that changes a unit's numbers: "Taiko War Drum: +1 attack" */
function Sources({ sources, cards }: { sources: StatSource[]; cards: Record<string, Card> }) {
  const byCard = new Map<string, StatSource[]>();
  for (const s of sources) byCard.set(`${s.kind}|${s.code}`, [...(byCard.get(`${s.kind}|${s.code}`) ?? []), s]);
  return [...byCard].map(([id, list]) => {
    const Icon = list[0].kind === 'weapon' ? Axe : RULE_ICON[list[0].kind];
    // The same card twice adds up
    const totals = new Map<StatSource['bonus'], number>();
    for (const s of list) totals.set(s.bonus, (totals.get(s.bonus) ?? 0) + s.amount);
    return (
      <Row key={id} icon={<Icon className={ICON} aria-hidden />} className={list.some((s) => s.amount < 0) ? 'text-[#d9b8ff]' : 'text-[#ffd9a0]'}>
        {cards[list[0].code]?.name}: {[...totals].map(([bonus, n]) => bonusText(bonus, n)).join(', ')}
      </Row>
    );
  });
}

/** Everything about a piece on the board, with the same words its card uses. */
export function UnitTooltip({ game, unit, card, cards, mine }: { game: GameView; unit: CardInstance; card: Card; cards: Record<string, Card>; mine: boolean }) {
  const s = card.unit!;
  const live = unit.live;
  const creature = card.type === 'creature';
  const terrain = terrainAt(game.terrain, unit.pos!);
  const dice = liveBonusDice(unit);
  const damage = creature ? unitDamage(card, unit) : null;
  const ownTurn = game.activePlayerId === (mine ? game.you.id : game.opponent.id);
  const keywords = live?.keywords ?? [];
  const speed = live?.speed ?? 0;
  const declared = game.attacks.some((a) => a.iid === unit.iid);
  return (
    <FloatingTip at={unit.pos!} width="w-[17rem]">
      <p className={`font-display text-[0.98rem] font-bold leading-tight ${mine ? 'text-ally' : 'text-foe'}`}>{card.name}</p>
      <p className="text-mist">{typeLine(card)}</p>
      <div className="mt-1.5 space-y-0.5">
        {creature && (
          <Row icon={<Sword className={`${ICON} text-[#ff8f7a]`} aria-hidden />}>
            {t('Attack')}: <b>{attackLabel(s.attack, dice, live?.attack)}</b>
            {/* A range only when there is one */}
            {damage![0] !== damage![1] && <span className="text-mist"> ({t('{n} damage', { n: rangeText(damage!) })})</span>}
          </Row>
        )}
        <Row icon={<Heart className={`${ICON} text-[#7fe0a0]`} fill="currentColor" aria-hidden />}>
          {t('HP')}: <b>{t('{hp} of {max}', { hp: unit.hp, max: live?.maxHp ?? s.hp })}</b>
        </Row>
        {creature && (
          <>
            <Row icon={<Footprints className={`${ICON} text-[#b7c1e6]`} aria-hidden />}>
              {t('Movement')}: <b>{speed}</b>
              {ownTurn && game.status === 'playing' && unit.movesLeft !== speed && !unit.summoningSick && <span className="text-mist"> ({t('{n} left', { n: unit.movesLeft })})</span>}
            </Row>
            <Row icon={<BowArrow className={`${ICON} text-[#8fd6ff]`} aria-hidden />}>
              {t('Range')}: <b>{reachText(s, live?.range)}</b>
            </Row>
          </>
        )}
        <Row icon={<TerrainIcon type={terrain} className={ICON} />}>
          {t('Standing on')}: <b>{terrainName(terrain)}</b>
          {live?.perk && <span className="text-[#d5e58f]"> ({perkText(live.perk)})</span>}
        </Row>
        {!!live?.guard && (
          <Row icon={<Shield className={`${ICON} text-[#a8f0ff]`} aria-hidden />}>
            {bonusText('guard', live.guard)}
          </Row>
        )}
      </div>
      {cardRules(card).length > 0 && (
        <div className="mt-1.5 space-y-0.5 border-t border-white/10 pt-1.5 text-[#f6e3b4]">
          {cardRules(card).map((r, i) => {
            const Icon = RULE_ICON[r.id];
            return (
              <Row key={i} icon={r.id === 'terrain' ? <TerrainIcon type={s.terrain!.type} className={ICON} /> : <Icon className={`${ICON} text-gold`} aria-hidden />}>
                {r.cost && (
                  <span className="mr-1 inline-flex translate-y-[0.15em]">
                    <ManaCost cost={r.cost} s="em" />
                  </span>
                )}
                {r.label && <b>{r.label}: </b>}
                {r.text}
                {r.id === 'ability' && unit.abilityUsed && <span className="text-mist"> ({t('used this turn')})</span>}
              </Row>
            );
          })}
        </div>
      )}
      {!!live?.sources.length && (
        <div className="mt-1.5 space-y-0.5 border-t border-white/10 pt-1.5">
          <Sources sources={live.sources} cards={cards} />
        </div>
      )}
      <div className="mt-1.5 space-y-0.5 empty:hidden">
        {unit.shielded && <p className="text-[#a8f0ff]">{t('Shielded: immune until its next turn')}</p>}
        {unit.rooted && <p className="text-[#d9b8ff]">{t('Rooted: cannot move')}</p>}
        {unit.disarmed && <p className="text-[#ffb3d1]">{t('Disarmed: its attacks are cancelled')}</p>}
        {declared && <p className="text-[#ff9b8c]">{t('Attack declared')}</p>}
        {creature && unit.summoningSick && (
          <p className="text-mist">{t(keywords.length === 0 ? 'Just deployed: acts next turn' : keywords.length === 2 ? 'Just deployed: can already act' : keywords[0] === 'rush' ? 'Just deployed: attacks next turn' : 'Just deployed: moves next turn')}</p>
        )}
        {creature && ownTurn && !unit.summoningSick && unit.attacked && <p className="text-mist">{t('Already attacked this turn')}</p>}
        {creature && dice.length > (live?.perk === 'attack' ? 1 : 0) && <p className="text-gold">{t('Empowered: its next attack is stronger')}</p>}
      </div>
    </FloatingTip>
  );
}
