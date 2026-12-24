import { Aura, CardDefinition, Color, COLORS, DiceFormula, DrawTrigger, manaValueOf, Rarity, SpellStats, Tribe, UnitAbility, UnitStats, WeaponStats } from './card';

/**
 * "Sakura Chronicles" (spec 010): anime-style expansion. 27 creatures (4 colorless), 6 spells, 6 artifacts and 6 weapons.
 * Stats are written out (no formula): HP ≈ 2 × mana value + 4, damage ≈ mana value + 2, less when the card does something else.
 */
const C: Rarity = 'common';
const U: Rarity = 'uncommon';
const R: Rarity = 'rare';
const M: Rarity = 'mythic';

/** "4" is flat damage, "2+1d6" adds dice. */
function dice(notation: string): DiceFormula {
  const m = notation.match(/^(?:(\d+)\+)?(\d+)d(\d+)$/);
  if (!m) return { base: Number(notation), count: 0, sides: 4 };
  return { base: Number(m[1] ?? 0), count: Number(m[2]), sides: Number(m[3]) as DiceFormula['sides'] };
}

const ability = (kind: UnitAbility['kind'], roll: string, cost: string, range?: number): UnitAbility => ({ kind, dice: dice(roll), cost, ...(range ? { range } : {}) });
const draw = (on: DrawTrigger['on'], amount = 1): DrawTrigger => ({ on, amount });
const colorsOf = (cost: string): Color[] => COLORS.filter((c) => cost.includes(c));

function base(code: string, name: string, cost: string, rarity: Rarity, art: string, flavor: string) {
  return { code: `SKR-${code}`, name, colors: colorsOf(cost), manaCost: cost, manaValue: manaValueOf(cost), power: 0, toughness: 0, rarity, art, flavor, set: 'sakura' as const };
}

/** Stats: HP, movement (squares), damage, and everything special about the card. */
function creature(
  [code, name, cost, rarity, art, flavor]: [string, string, string, Rarity, string, string],
  tribe: Tribe,
  hp: number,
  squares: number,
  attack: string,
  extra: Partial<UnitStats> = {},
): CardDefinition {
  const d = dice(attack);
  const average = d.base + (d.count * (d.sides + 1)) / 2;
  return {
    ...base(code, name, cost, rarity, art, flavor),
    type: 'creature',
    tribe,
    power: Math.max(1, Math.round((average - 1.5) / 1.2)),
    toughness: Math.round((hp - 2) / 2),
    unit: { hp, speed: squares * 5, range: 1, attack: d, ...extra },
  };
}

const creatures: CardDefinition[] = [
  creature(['W01', 'Dawn Shrine Maiden', '1W', C, '⛩️', 'She sweeps the shrine at dawn and the wounded at dusk.'], 'mage', 8, 2, '3', { ability: ability('mend', '1d6', 'W', 2) }),
  creature(['W02', 'Wandering Ronin', '2W', U, '🍂', 'No master, no home, no hesitation.'], 'samurai', 8, 2, '4', { keywords: ['ambush'] }),
  creature(['W03', 'Crane Samurai', '2W', C, '🕊️', 'A thousand cranes folded, a thousand duels won.'], 'samurai', 10, 2, '4', { synergy: { kind: 'swarm', tribe: 'samurai', bonus: 'attack', amount: 1, max: 2 } }),
  creature(['W04', 'Shogun of the Rising Sun', '3WW', M, '🏯', 'Where his fan points, an army walks.'], 'samurai', 16, 2, '7', { keywords: ['rush'], synergy: { kind: 'lord', tribe: 'samurai', bonus: 'attack', amount: 2 } }),

  creature(['U01', 'Tide Kunoichi', '1U', C, '💦', 'The river never tells who crossed it.'], 'ninja', 8, 3, '3', { keywords: ['rush'], terrain: { type: 'river', perk: 'attack' } }),
  creature(['U02', 'Scroll Apprentice', '2U', C, '📜', 'Failed the exam. Rewrote the exam.'], 'mage', 8, 2, '3', { range: 2, draw: draw('deploy') }),
  creature(['U03', 'Kappa Trickster', '1U', U, '🥒', 'Bow to it. It must bow back.'], 'yokai', 8, 2, '3', { terrain: { type: 'river', perk: 'guard' }, ability: ability('root', '0', '1U', 2) }),
  creature(['U04', 'Ryujin, Sea Dragon', '4UU', M, '🐉', 'The tide is only his breathing.'], 'dragon', 16, 2, '2+2d6', { range: 2, attackShape: 'line', terrain: { type: 'river', perk: 'attack' }, draw: draw('nexus_hit') }),

  creature(['B01', 'Rooftop Shinobi', 'B', C, '🌙', 'You heard a cat. You hope it was a cat.'], 'ninja', 4, 2, '3', { keywords: ['rush'] }),
  creature(['B02', 'Nine-Tailed Kitsune', '3BB', M, '🦊', 'Each tail is a promise somebody regretted.'], 'yokai', 14, 2, '2+1d8', { range: 2, draw: draw('kill'), synergy: { kind: 'lord', tribe: 'yokai', bonus: 'attack', amount: 1 } }),
  creature(['B03', 'Crimson-Mask Oni', '3B', U, '👹', 'The mask cracked. It was not a mask.'], 'yokai', 14, 1, '2+1d8', { terrain: { type: 'mountain', perk: 'attack' } }),
  creature(['B04', 'Cursed Blade Assassin', '2B', R, '🗡️', 'The sword chooses the target. She only follows.'], 'ninja', 8, 2, '2+1d6', { keywords: ['rush', 'ambush'] }),
  creature(['B05', 'Shadow Grandmaster', '2BB', R, '🥷', 'He taught them everything. Almost everything.'], 'ninja', 12, 2, '5', { ability: ability('disarm', '0', '1B', 3), synergy: { kind: 'lord', tribe: 'ninja', bonus: 'attack', amount: 1 } }),

  creature(['R01', 'Firework Artisan', '1R', C, '🎆', 'Every masterpiece lasts two seconds.'], 'mage', 6, 2, '1d6', { range: 2 }),
  creature(['R02', 'Crimson Duelist', '1R', U, '🌹', 'First strike, last word.'], 'samurai', 6, 2, '3', { keywords: ['rush', 'ambush'] }),
  creature(['R03', 'Akane, Mecha Pilot', '2R', R, '🚀', 'Thirty tons of steel, one stubborn girl.'], 'warrior', 10, 2, '4', { synergy: { kind: 'lord', tribe: 'construct', bonus: 'attack', amount: 1 } }),
  creature(['R04', 'Dragon Fist Master', '3R', R, '🐲', 'Ten years of silence, one very loud punch.'], 'warrior', 12, 2, '2+1d6', { keywords: ['ambush'], ability: ability('empower_attack', '1d6', 'R') }),
  creature(['R05', 'Lantern Fox', '2R', C, '🏮', 'It steals the flame and leaves the lamp.'], 'yokai', 8, 3, '1+1d6', { synergy: { kind: 'swarm', tribe: 'yokai', bonus: 'attack', amount: 1, max: 2 } }),

  creature(['G01', 'Tanuki Merchant', '2G', C, '🎒', 'Fair prices, for him.'], 'yokai', 10, 2, '3', { draw: draw('deploy') }),
  creature(['G02', 'Bamboo Panda Monk', '2G', U, '🐼', 'Breathe in. Breathe out. Break the wall.'], 'beast', 14, 1, '4', { ability: ability('mend', '1d6', '1G', 2) }),
  creature(['G03', 'Leaf Village Archer', '1G', C, '🍃', 'One leaf falls. Then the arrow.'], 'ninja', 6, 2, '3', { range: 3, minRange: 2, terrain: { type: 'forest', perk: 'attack' } }),
  creature(['G04', 'Little Kodama', 'G', C, '👻', 'When it rattles its head, the tree is happy.'], 'spirit', 4, 1, '2', { terrain: { type: 'forest', perk: 'guard' }, draw: draw('death') }),
  creature(['G05', 'Antlered Forest God', '4GG', M, '🦌', 'Flowers bloom where it steps, and wither when it leaves.'], 'spirit', 20, 2, '8', { terrain: { type: 'forest', perk: 'guard' }, synergy: { kind: 'lord', tribe: 'spirit', bonus: 'guard', amount: 1 } }),

  creature(['C01', 'Clockwork Doll', '1', C, '🪆', 'Wind her up and step aside.'], 'construct', 4, 2, '2', { keywords: ['rush'] }),
  creature(['C02', 'Courier Drone', '3', C, '🛸', 'Delivered before you ordered it.'], 'construct', 8, 3, '2', { draw: draw('deploy') }),
  creature(['C03', 'Titan Mecha MK-0', '6', R, '🤖', 'The prototype was never meant to stop.'], 'construct', 20, 1, '8', { ability: ability('shield', '0', '3') }),
  creature(['C04', 'Nameless Wanderer', '3', U, '🧣', 'Ask his name and he will ask for yours.'], 'samurai', 10, 2, '4'),
];

const spell = (row: [string, string, string, Rarity, string, string], stats: SpellStats): CardDefinition => ({ ...base(...row), type: 'spell', spell: stats });

const spells: CardDefinition[] = [
  spell(['S01', 'Binding Talisman', 'W', C, '🧧', 'Ink, paper, and a very firm no.'], { effect: 'disarm' }),
  spell(['S02', 'Scroll of Foresight', '2U', C, '👁️', 'Tomorrow is only badly filed.'], { effect: 'draw', amount: 2 }),
  spell(['S03', 'Sealing Chains', '2U', U, '⛓️', 'Every link is a word nobody dares to say.'], { effect: 'stun' }),
  spell(['S04', 'Midnight Kunai', 'B', C, '🔪', 'Three knives. You only saw two.'], { effect: 'damage', dice: dice('1+1d4') }),
  spell(['S05', 'Aura Burst', '1R', U, '🔥', 'This is not even his final form.'], { effect: 'empower', dice: dice('2d6') }),
  spell(['S06', 'Grasping Roots', '1G', C, '🌿', 'The forest asks you to stay.'], { effect: 'root', dice: dice('1d6') }),
];

/** Artifacts keep their HP and ability in `unit` like creatures do, with no movement and no attack. */
const artifact = (row: [string, string, string, Rarity, string, string], hp: number, aura?: Aura, power?: UnitAbility): CardDefinition => ({
  ...base(...row),
  type: 'artifact',
  toughness: Math.round((hp - 2) / 2),
  unit: { hp, speed: 0, range: 0, attack: dice('0'), ...(power ? { ability: power } : {}) },
  ...(aura ? { aura } : {}),
});

const artifacts: CardDefinition[] = [
  artifact(['A01', 'Taiko War Drum', '2', U, '🥁', 'The heart of the army, beaten with sticks.'], 8, { kind: 'attack', amount: 1, radius: 2 }),
  artifact(['A02', 'Sakura Shrine', '1W', U, '🌸', 'Petals fall upwards here.'], 10, { kind: 'heal', amount: 2, radius: 1 }),
  artifact(['A03', 'Guardian Lantern', '2', C, '🏮', 'Its lion never blinks.'], 10, { kind: 'guard', amount: 1, radius: 2 }),
  artifact(['A04', 'Cursed Idol', '2B', R, '🗿', 'Do not count its arms. It counts yours.'], 8, { kind: 'weaken', amount: 2, radius: 2 }),
  artifact(['A05', 'Astral Library', '2U', R, '📚', 'The books borrow you.'], 8, undefined, ability('draw', '1', '2')),
  artifact(['A06', 'Wind Banner', '1G', U, '🎏', 'Follow it and the road gets shorter.'], 8, { kind: 'speed', amount: 1, radius: 2 }),
];

const weapon = (row: [string, string, string, Rarity, string, string], stats: WeaponStats): CardDefinition => ({ ...base(...row), type: 'weapon', weapon: stats });

const weapons: CardDefinition[] = [
  weapon(['E01', 'Training Katana', '1', C, '⚔️', 'Dull enough for school, sharp enough for the way home.'], { attack: 1, hp: 2 }),
  weapon(['E02', 'Moonlight Naginata', '1W', R, '🌙', 'It reaches whatever the moon can see.'], { attack: 1, range: 1 }),
  weapon(['E03', 'Soul Kusarigama', '1B', U, '⛓️', 'The chain finds you. The sickle finishes.'], { attack: 2, keyword: 'ambush' }),
  weapon(['E04', 'Dragon-Scale Shield', '2', U, '🛡️', 'One scale, freely given. The dragon has others.'], { hp: 4, guard: 1 }),
  weapon(['E05', 'Winged Geta', '1', C, '🩴', 'Loud on stone, silent on air.'], { speed: 1, keyword: 'rush' }),
  weapon(['E06', 'Volcano Odachi', '2RR', R, '🌋', 'Forged in a crater, cooled in battle.'], { attack: 4 }),
];

export const SAKURA_SET: CardDefinition[] = [...creatures, ...spells, ...artifacts, ...weapons];
