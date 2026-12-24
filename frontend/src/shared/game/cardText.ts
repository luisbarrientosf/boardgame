/**
 * The wording of the game (spec 010): cards, tooltips and previews all read their texts from here,
 * so the same thing is always said the same way, in the language of the player.
 */
import type { AbilityKind, Aura, Card, DrawTrigger, Keyword, SpellEffect, SpellStats, StatSource, Synergy, Terrain, TerrainPerk, Tribe, UnitAbility, WeaponStats } from '../api/types';
import { plural, t } from '../i18n';
import { COLOR_META, realmOf } from '../ui/theme';
import { FEET_PER_SQUARE, formatDice, type ReachStats } from './board';

const TERRAIN: Record<Terrain, string> = { plains: 'Plains', forest: 'Forest', sand: 'Sand', river: 'River', mountain: 'Mountain' };
export const terrainName = (type: Terrain) => t(TERRAIN[type]);

const PERK: Record<TerrainPerk, string> = { attack: '+1d4 attack', guard: '−2 damage taken', range: '+1 range' };
export const perkText = (perk: TerrainPerk) => t(PERK[perk]);

const TRIBE: Record<Tribe, [one: string, many: string]> = {
  warrior: ['Warrior', 'Warriors'],
  mage: ['Mage', 'Mages'],
  beast: ['Beast', 'Beasts'],
  spirit: ['Spirit', 'Spirits'],
  undead: ['Undead', 'Undead creatures'],
  dragon: ['Dragon', 'Dragons'],
  construct: ['Construct', 'Constructs'],
  samurai: ['Samurai', 'Samurai creatures'],
  ninja: ['Ninja', 'Ninjas'],
  yokai: ['Yokai', 'Yokai creatures'],
};
export const TRIBES = Object.keys(TRIBE) as Tribe[];
export const tribeName = (tribe: Tribe) => t(TRIBE[tribe][0]);
const tribePlural = (tribe: Tribe) => t(TRIBE[tribe][1]);

const TYPE: Record<Card['type'], string> = { creature: 'Creature', land: 'Basic Land', spell: 'Spell', artifact: 'Artifact', weapon: 'Weapon' };
export const typeName = (type: Card['type']) => t(TYPE[type]);

const SPELL: Record<SpellEffect, string> = {
  damage: 'Damage',
  destroy: 'Destroy',
  heal: 'Heal',
  empower: 'Empower',
  haste: 'Haste',
  shield: 'Shield',
  draw: 'Draw',
  disarm: 'Disarm',
  root: 'Root',
  stun: 'Seal',
};
export const spellName = (effect: SpellEffect) => t(SPELL[effect]);

const ABILITY: Record<AbilityKind, string> = {
  heal: 'Heal',
  empower_attack: 'Empower attack',
  empower_move: 'Empower movement',
  draw: 'Draw',
  shield: 'Shield',
  mend: 'Heal ally',
  root: 'Root',
  disarm: 'Disarm',
};
export const abilityName = (kind: AbilityKind) => t(ABILITY[kind]);

export const keywordName = (k: Keyword) => t(k === 'rush' ? 'Rush' : 'Ambush');
const keywordText = (k: Keyword) => t(k === 'rush' ? 'can move the turn it enters' : 'can attack the turn it enters');

/** "Creature · Samurai", "Spell · Heal"… */
export function typeLine(card: Card): string {
  const extra = card.tribe ? tribeName(card.tribe) : card.spell ? spellName(card.spell.effect) : null;
  return [typeName(card.type), extra].filter(Boolean).join(' · ');
}

/** Movement in squares, the only unit players see */
export const movementOf = (card: Card) => Math.floor((card.unit?.speed ?? 0) / FEET_PER_SQUARE);

/** Where a unit can attack, always said positively: "adjacent", "diagonal", "2–3 squares, in a straight line". */
export function reachText(u: ReachStats, max = u.range): string {
  const min = u.minRange ?? 1;
  if (max <= 1) return t(u.attackShape === 'diagonal' ? 'diagonal' : 'adjacent');
  const distance = min === max ? t('{n} squares', { n: max }) : min > 1 ? t('{min}–{n} squares', { min, n: max }) : t('up to {n} squares', { n: max });
  return u.attackShape ? `${distance}, ${t(u.attackShape === 'line' ? 'in a straight line' : 'diagonal')}` : distance;
}

/** "in adjacent squares" or "within 2 squares" */
const nearText = (radius: number) => (radius <= 1 ? t('in adjacent squares') : t('within {n} squares', { n: radius }));

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
/** "+1 attack", "+2 HP", "−1 damage taken"… */
export function bonusText(bonus: StatSource['bonus'], amount: number): string {
  if (bonus === 'guard') return t('−{n} damage taken', { n: amount });
  const label = { attack: '{n} attack', hp: '{n} HP', range: '{n} range', speed: '{n} movement' }[bonus];
  return t(label, { n: signed(amount) });
}

export function spellText(spell: SpellStats): string {
  const d = spell.dice ? formatDice(spell.dice) : '';
  switch (spell.effect) {
    case 'damage':
      return t(spell.nexus ? 'Deal {d} damage to an enemy unit or the enemy Nexus.' : 'Deal {d} damage to an enemy unit.', { d });
    case 'destroy':
      return t('Destroy an enemy unit.');
    case 'heal':
      return t('Heal one of your units for {d} HP.', { d });
    case 'empower':
      return t("Your creature's next attack this turn deals +{d}.", { d });
    case 'haste':
      return t('Your creature gains {d} movement this turn.', { d });
    case 'shield':
      return t('Your unit is immune to damage and enemy spells until your next turn.');
    case 'draw':
      return plural(spell.amount ?? 1, 'Draw a card.', 'Draw {n} cards.');
    case 'disarm':
      return t("An enemy creature's attacks are cancelled until the end of its turn.");
    case 'root':
      return [t('An enemy creature cannot move until the end of its turn.'), d && t('Deal {d} damage to it.', { d })].filter(Boolean).join(' ');
    case 'stun':
      return t('An enemy creature cannot move or attack until the end of its turn.');
  }
}

function abilityText({ kind, dice, range = 1 }: UnitAbility): string {
  const d = formatDice(dice);
  const near = nearText(range);
  switch (kind) {
    case 'heal':
      return t('Heals itself {d} HP.', { d });
    case 'empower_attack':
      return t('Its next attack this turn deals +{d}.', { d });
    case 'empower_move':
      return t('Gains {d} movement this turn.', { d });
    case 'draw':
      return plural(dice.base || 1, 'Draw a card.', 'Draw {n} cards.');
    case 'shield':
      return t('Immune to damage and enemy spells until your next turn.');
    case 'mend':
      return t('Heals one of your units ({near}) {d} HP.', { near, d });
    case 'root':
      return t('An enemy creature ({near}) cannot move until the end of its turn.', { near });
    case 'disarm':
      return t("An enemy creature's attacks ({near}) are cancelled until the end of its turn.", { near });
  }
}

const synergyText = (s: Synergy) =>
  s.kind === 'lord'
    ? t('Your other {tribe}: {bonus}.', { tribe: tribePlural(s.tribe), bonus: bonusText(s.bonus, s.amount) })
    : t(s.max ? '{bonus} for each other {tribe} of yours (up to {max}).' : '{bonus} for each other {tribe} of yours.', { bonus: bonusText(s.bonus, s.amount), tribe: tribeName(s.tribe), max: signed(s.max ?? 0) });

const DRAW_ON: Record<DrawTrigger['on'], string> = {
  deploy: 'When it enters',
  kill: 'When it destroys an enemy',
  nexus_hit: 'When it hits the Nexus',
  death: 'When it dies',
};
const drawText = (d: DrawTrigger) => plural(d.amount, 'draw a card.', 'draw {n} cards.');

function auraText({ kind, amount, radius }: Aura): string {
  const near = nearText(radius);
  if (kind === 'heal') return t('At the start of your turn, heals {n} HP to your creatures ({near}).', { n: amount, near });
  if (kind === 'weaken') return t('Enemy creatures ({near}): {bonus}.', { near, bonus: bonusText('attack', -amount) });
  return t('Your creatures ({near}): {bonus}.', { near, bonus: bonusText(kind, amount) });
}

const weaponText = (w: WeaponStats) => (['attack', 'hp', 'range', 'speed', 'guard'] as const).filter((b) => w[b]).map((b) => bonusText(b, w[b]!)).join(', ');

export interface RuleLine {
  id: 'spell' | 'keyword' | 'ability' | 'aura' | 'weapon' | 'synergy' | 'draw' | 'terrain';
  /** Bold start of the line */
  label?: string;
  text: string;
  /** Mana cost, abilities only */
  cost?: string;
}

/** Everything a card does, line by line. The printed card, the tooltips and the previews show exactly this. */
export function cardRules(card: Card): RuleLine[] {
  const lines: RuleLine[] = [];
  const u = card.unit;
  const keyword = (k: Keyword) => lines.push({ id: 'keyword', label: keywordName(k), text: `${keywordText(k)}.` });
  if (card.spell) lines.push({ id: 'spell', text: spellText(card.spell) });
  if (card.aura) lines.push({ id: 'aura', text: auraText(card.aura) });
  if (card.weapon) {
    const bonus = weaponText(card.weapon);
    if (bonus) lines.push({ id: 'weapon', label: t('Bearer'), text: `${bonus}.` });
    if (card.weapon.keyword) keyword(card.weapon.keyword);
  }
  u?.keywords?.forEach(keyword);
  if (u?.ability) lines.push({ id: 'ability', cost: u.ability.cost, text: abilityText(u.ability) });
  if (u?.draw) lines.push({ id: 'draw', label: t(DRAW_ON[u.draw.on]), text: drawText(u.draw) });
  if (u?.synergy) lines.push({ id: 'synergy', text: synergyText(u.synergy) });
  if (u?.terrain) lines.push({ id: 'terrain', label: t('On {terrain}', { terrain: terrainName(u.terrain.type) }), text: `${perkText(u.terrain.perk)}.` });
  return lines;
}

export const ruleText = (r: RuleLine) => [r.label && `${r.label}:`, r.text].filter(Boolean).join(' ');

/** One-line summary for native tooltips, with the same words as the card. */
export function cardSummary(card: Card): string {
  if (card.type === 'land') return `${card.name}: ${t('basic land, gives {color} mana', { color: COLOR_META[realmOf(card)].name })}`;
  const u = card.unit;
  const parts: string[] = [];
  if (u && card.type === 'creature') parts.push(`${t('Attack')}: ${formatDice(u.attack)}`, `${t('HP')}: ${u.hp}`, `${t('Movement')}: ${movementOf(card)}`, `${t('Range')}: ${reachText(u)}`);
  else if (u) parts.push(`${t('HP')}: ${u.hp}`);
  return `${card.name}\n${[...parts, ...cardRules(card).map(ruleText)].join('\n')}`;
}
