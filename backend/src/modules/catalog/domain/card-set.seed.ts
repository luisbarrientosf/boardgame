import { AbilityKind, CardDefinition, Color, DiceFormula, DiceSides, manaValueOf, Rarity, SpellEffect, Synergy, TerrainAffinity, Tribe, UnitStats } from './card';

/**
 * "Genesis" set — 65 invented creatures (13 per color), 21 spells and 5 basic lands.
 * Stat budget guideline: power + toughness ≈ 2 × mana value + 1, rarer cards get +1/+2.
 * Row: [code, name, cost, power, toughness, rarity, art, flavor]
 */
type Row = [string, string, string, number, number, Rarity, string, string];

const C: Rarity = 'common';
const U: Rarity = 'uncommon';
const R: Rarity = 'rare';
const M: Rarity = 'mythic';

const rows: Record<Color, Row[]> = {
  W: [
    ['W01', 'Lantern Squire', 'W', 1, 2, C, '🏮', 'Every great knight once carried the light for another.'],
    ['W02', 'Dawnfield Scout', 'W', 2, 1, C, '🌅', 'First to ride, first to warn.'],
    ['W03', 'Shieldbearer Acolyte', '1W', 1, 4, C, '🛡️', 'Her vow is simple: not one step back.'],
    ['W04', 'Gilded Pikeman', '1W', 2, 2, C, '🔱', 'Polished for parade, sharpened for war.'],
    ['W05', 'Haloed Lynx', '1W', 2, 3, U, '🐈', 'It hunts only what the light reveals.'],
    ['W06', 'Cathedral Warden', '2W', 2, 4, C, '⛪', 'The doors close at dusk. So does his patience.'],
    ['W07', 'Sunspear Captain', '2W', 3, 3, U, '☀️', 'Her spear is lit from within.'],
    ['W08', 'Ivory Gryphon', '3W', 3, 4, C, '🦅', 'It nests only on the highest spires.'],
    ['W09', 'Bastion Colossus', '3WW', 3, 6, U, '🗿', 'Built to hold the gate for a thousand years.'],
    ['W10', 'Aurelian Paladin', '2WW', 4, 4, R, '⚔️', 'Faith forged into steel.'],
    ['W11', 'Seraph of Morning Bells', '3WW', 4, 5, R, '🔔', 'When she sings, the night retreats.'],
    ['W12', 'Archon of the First Light', '4WW', 6, 6, M, '👼', 'Older than the sun it guards.'],
    ['W13', 'Dune Lancer', '1W', 2, 2, C, '🐪', 'The desert parts for her banner.'],
  ],
  U: [
    ['U01', 'Brine Sprite', 'U', 1, 2, C, '💧', 'A splash, a giggle, and it is gone.'],
    ['U02', 'Reef Watcher', 'U', 0, 4, C, '🐚', 'It sees all and does nothing. Usually.'],
    ['U03', 'Coral Sentinel', '1U', 1, 4, C, '🪸', 'Grown, not built.'],
    ['U04', 'Tidecaller Adept', '1U', 2, 2, C, '🌊', 'The sea answers those who listen first.'],
    ['U05', 'Glimmer Eel', '1U', 3, 1, U, '⚡', 'Beautiful, until it touches you.'],
    ['U06', 'Fogbank Drake', '2U', 2, 4, C, '🌫️', 'You hear its wings long before you see them.'],
    ['U07', 'Deepwater Lurker', '2U', 3, 3, U, '🦑', 'Patient as the abyss.'],
    ['U08', 'Kraken Spawn', '3U', 2, 6, C, '🐙', 'Small, for a kraken.'],
    ['U09', 'Stormglass Djinn', '3U', 4, 4, R, '🌀', 'Bottled storms make poor prisons.'],
    ['U10', 'Pearlback Turtle', '3UU', 2, 8, U, '🐢', 'Empires rose and fell on its shell.'],
    ['U11', 'Admiral of Currents', '3UU', 4, 5, R, '⚓', 'Every tide is under her command.'],
    ['U12', 'Abyssal Leviathan', '4UU', 6, 7, M, '🐋', 'The ocean floor is its shadow.'],
    ['U13', 'River Naiad', '1U', 1, 3, U, '🧜', 'The current carries her voice, and her arrows.'],
  ],
  B: [
    ['B01', 'Gravecrawler Rat', 'B', 2, 1, C, '🐀', 'It knows every tunnel under the city.'],
    ['B02', 'Ashen Thrall', 'B', 1, 2, C, '🧟', 'It remembers nothing but orders.'],
    ['B03', 'Bone Picker', '1B', 2, 2, C, '🦴', 'Nothing is wasted in the marsh.'],
    ['B04', 'Nightfang Bat', '1B', 3, 1, C, '🦇', 'A thousand of them blot out the moon.'],
    ['B05', 'Crypt Stalker', '1B', 3, 2, U, '🕷️', 'Silk, silence, and then nothing.'],
    ['B06', 'Mire Ghoul', '2B', 3, 3, C, '👹', 'The bog keeps what it takes.'],
    ['B07', 'Hollow Knight', '2B', 4, 2, U, '🪖', 'The armor fights on without its owner.'],
    ['B08', 'Plague Brute', '3B', 4, 4, C, '☠️', 'It does not need to win. Only to arrive.'],
    ['B09', 'Vampire Countess', '2BB', 5, 3, R, '🧛', 'Her invitations are never declined.'],
    ['B10', 'Duskborn Reaper', '3BB', 5, 4, U, '💀', 'It harvests at the hour between hours.'],
    ['B11', 'Lich of the Sunken Crypt', '3BB', 5, 5, R, '🪦', 'Death was merely a career change.'],
    ['B12', 'Dread Wyrm of Ashes', '4BB', 7, 6, M, '🐉', 'Where it flies, the sky turns grey.'],
    ['B13', 'Dune Stalker', '2B', 3, 2, C, '🦂', 'It waits beneath the sand for the careless.'],
  ],
  R: [
    ['R01', 'Spark Imp', 'R', 2, 1, C, '😈', 'Mischief with a short fuse.'],
    ['R02', 'Kindle Goblin', 'R', 2, 1, C, '👺', 'Fire is just a fast friend.'],
    ['R03', 'Blazing Berserker', '1R', 3, 1, C, '🔥', 'Defense is for people with plans.'],
    ['R04', 'Magma Pup', '1R', 2, 2, C, '🐕', 'Do not pet. Seriously.'],
    ['R05', 'Scorchclaw Raptor', '1R', 3, 2, U, '🦖', 'It leaves burning footprints.'],
    ['R06', 'Furnace Brawler', '2R', 4, 2, C, '👊', 'He punches first and asks never.'],
    ['R07', 'Volcanic Ogre', '2R', 3, 3, C, '🌋', 'Born in the caldera, raised by the quake.'],
    ['R08', 'Pyre Champion', '3R', 5, 3, U, '🏆', 'Victory tastes like smoke.'],
    ['R09', 'Flameheart Warlord', '2RR', 5, 3, R, '🪓', 'His war drums are heartbeats of fire.'],
    ['R10', 'Molten Behemoth', '3RR', 6, 4, U, '🦏', 'It does not walk; it flows.'],
    ['R11', 'Cindermaw Wyvern', '3RR', 5, 5, R, '🐲', 'Its breath writes its name on the hills.'],
    ['R12', 'Phoenix Sovereign', '4RR', 7, 5, M, '🐦‍🔥', 'Every ending is its coronation.'],
    ['R13', 'Crag Slinger', '1R', 2, 1, U, '🪨', 'From the peaks, every target is close enough.'],
  ],
  G: [
    ['G01', 'Moss Beetle', 'G', 1, 2, C, '🪲', 'Slow, steady, and covered in moss.'],
    ['G02', 'Thornpaw Cub', 'G', 2, 1, C, '🐻', 'Small claws, big ambitions.'],
    ['G03', 'Grove Stag', '1G', 2, 3, C, '🦌', 'Its antlers grow leaves in spring.'],
    ['G04', 'Barkhide Boar', '1G', 3, 2, C, '🐗', 'It charges at anything that moves. Or does not.'],
    ['G05', 'Vinecoil Serpent', '1G', 3, 3, U, '🐍', 'The jungle has many arms.'],
    ['G06', 'Rootback Bear', '2G', 3, 4, C, '🌳', 'A forest grows on its back.'],
    ['G07', 'Ironbark Guardian', '2G', 2, 5, C, '🪵', 'Axes break. It does not.'],
    ['G08', 'Wildwood Troll', '3G', 5, 4, U, '🧌', 'It eats trees for breakfast and knights for lunch.'],
    ['G09', 'Primal Mammoth', '2GG', 5, 5, R, '🦣', 'The ground remembers its every step.'],
    ['G10', 'Elder Treant', '3GG', 5, 6, U, '🌲', 'It has seen ten thousand winters.'],
    ['G11', 'Canopy Behemoth', '3GG', 6, 6, R, '🦍', 'King of everything under the leaves.'],
    ['G12', 'Worldroot Ancient', '4GG', 8, 8, M, '🌍', 'Its roots hold the world together.'],
    ['G13', 'Thicket Ranger', '1G', 2, 2, C, '🏹', 'You will not see her. You will see the arrow.'],
  ],
};

const PREFIX: Record<Color, string> = { W: 'DAW', U: 'TID', B: 'DSK', R: 'EMB', G: 'WLD' };

// ------------------------------------------------------------------ board stats (spec 007)

/**
 * Attack by power (spec 008). Most units deal flat damage; only the units in DICE_ATTACKERS roll dice.
 * Both tables have about the same average (≈ 1.2 × power + 1.5), so dice only add variance.
 */
const FLAT_BY_POWER = [2, 3, 4, 5, 6, 7, 8, 10, 11];
const DICE_BY_POWER: DiceFormula[] = [
  { base: 0, count: 1, sides: 4 },
  { base: 0, count: 1, sides: 4 },
  { base: 1, count: 1, sides: 4 },
  { base: 1, count: 1, sides: 6 },
  { base: 2, count: 1, sides: 6 },
  { base: 2, count: 1, sides: 8 },
  { base: 3, count: 1, sides: 8 },
  { base: 3, count: 2, sides: 6 },
  { base: 4, count: 2, sides: 6 },
];

/** Wild, reckless or magical attackers whose damage is a dice roll; everyone else hits for a fixed amount. */
const DICE_ATTACKERS = new Set([
  'W10', 'W12', // paladin's smite, archon's judgement
  'U05', 'U09', 'U12', // eel shocks, storms, leviathan
  'B05', 'B07', 'B09', 'B10', 'B12', // ambushers and reapers
  'R03', 'R05', 'R06', 'R08', 'R10', 'R11', 'R12', // fire is unpredictable
  'G04', 'G08', 'G11', // charging beasts
]);

/**
 * Base speed (feet, 5 ft = 1 square) per color. Most units move 2 squares a turn; green is sturdy and moves 1;
 * FAST units get +1 square (3 at most), very tough ones (toughness ≥ 6) lose 1 (1 at least).
 */
const SPEED_BY_COLOR: Record<Color, number> = { W: 10, U: 10, B: 10, R: 10, G: 5 };

/** Flying or swift creatures move further. */
const FAST = new Set(['W02', 'W08', 'W11', 'W12', 'U01', 'U05', 'U06', 'B04', 'B12', 'R01', 'R05', 'R11', 'R12', 'G02']);

/** Ranged attackers and their range (squares). */
const RANGED: Record<string, number> = {
  W07: 3, W11: 3, U01: 2, U04: 2, U09: 3, U11: 3, B05: 2, B11: 3, R01: 2, R11: 3, R12: 2, G05: 2, B12: 2, U12: 2,
  U13: 2, R13: 3, G13: 2,
};

/** Simple activated abilities: [kind, dice count, dice sides, mana cost]. */
const ABILITIES: Record<string, [AbilityKind, number, DiceSides, string]> = {
  W01: ['heal', 1, 4, 'W'],
  W06: ['heal', 1, 6, '1W'],
  W10: ['empower_attack', 1, 6, 'W'],
  W12: ['heal', 1, 8, 'W'],
  U02: ['heal', 1, 4, 'U'],
  U05: ['empower_move', 1, 2, 'U'],
  U10: ['heal', 1, 6, '1U'],
  B03: ['heal', 1, 4, 'B'],
  B05: ['empower_attack', 1, 4, 'B'],
  B09: ['heal', 1, 6, 'B'],
  R03: ['empower_attack', 1, 4, 'R'],
  R06: ['empower_attack', 1, 4, 'R'],
  R09: ['empower_attack', 1, 6, 'R'],
  R04: ['empower_move', 1, 2, 'R'],
  G02: ['empower_move', 1, 2, 'G'],
  G04: ['empower_move', 1, 2, 'G'],
  G07: ['heal', 1, 6, '1G'],
  G09: ['empower_attack', 1, 6, 'G'],
};

/** Attack patterns other than the default diamond (spec 008): [shape, minimum distance]. */
const REACH: Record<string, ['line' | 'diagonal' | undefined, number | undefined]> = {
  W07: ['line', undefined], // spear throws along rows and columns
  U11: ['line', undefined], // broadside cannons
  R11: ['line', undefined], // fire breath
  B04: ['diagonal', undefined], // swoops in from the corners
  B05: ['diagonal', undefined], // leaps
  B11: ['diagonal', undefined],
  U09: [undefined, 2], // storms from afar: cannot hit adjacent squares
  R13: [undefined, 2], // slinger
  G13: [undefined, 2], // archer
};

/** Terrain affinity (spec 008): stride through that terrain + a perk while standing on it. */
const TERRAIN: Record<string, TerrainAffinity> = {
  W02: { type: 'plains', perk: 'attack' },
  W08: { type: 'mountain', perk: 'attack' },
  W09: { type: 'plains', perk: 'guard' },
  W13: { type: 'sand', perk: 'attack' },
  U01: { type: 'river', perk: 'range' },
  U07: { type: 'river', perk: 'attack' },
  U08: { type: 'river', perk: 'guard' },
  U12: { type: 'river', perk: 'attack' },
  U13: { type: 'river', perk: 'range' },
  B04: { type: 'mountain', perk: 'attack' },
  B06: { type: 'river', perk: 'guard' },
  B13: { type: 'sand', perk: 'attack' },
  R05: { type: 'sand', perk: 'attack' },
  R07: { type: 'mountain', perk: 'guard' },
  R11: { type: 'mountain', perk: 'range' },
  R13: { type: 'mountain', perk: 'range' },
  G03: { type: 'forest', perk: 'attack' },
  G05: { type: 'forest', perk: 'range' },
  G06: { type: 'forest', perk: 'guard' },
  G10: { type: 'forest', perk: 'guard' },
  G11: { type: 'forest', perk: 'attack' },
  G13: { type: 'forest', perk: 'attack' },
};

/** Tribes per color, in card order (spec 010). */
const TRIBE_BY_COLOR: Record<Color, Tribe[]> = {
  W: ['warrior', 'warrior', 'warrior', 'warrior', 'beast', 'warrior', 'warrior', 'beast', 'construct', 'warrior', 'spirit', 'spirit', 'warrior'],
  U: ['spirit', 'beast', 'construct', 'mage', 'beast', 'dragon', 'beast', 'beast', 'spirit', 'beast', 'warrior', 'beast', 'spirit'],
  B: ['beast', 'undead', 'undead', 'beast', 'beast', 'undead', 'undead', 'undead', 'undead', 'undead', 'undead', 'dragon', 'beast'],
  R: ['spirit', 'warrior', 'warrior', 'beast', 'beast', 'warrior', 'warrior', 'warrior', 'warrior', 'beast', 'dragon', 'beast', 'warrior'],
  G: ['beast', 'beast', 'beast', 'beast', 'beast', 'beast', 'spirit', 'beast', 'beast', 'spirit', 'beast', 'spirit', 'warrior'],
};

const SYNERGIES: Record<string, Synergy> = {
  W11: { kind: 'lord', tribe: 'spirit', bonus: 'guard', amount: 1 },
  B11: { kind: 'lord', tribe: 'undead', bonus: 'attack', amount: 1 },
  R09: { kind: 'lord', tribe: 'warrior', bonus: 'attack', amount: 1 },
  G11: { kind: 'lord', tribe: 'beast', bonus: 'attack', amount: 1 },
  B01: { kind: 'swarm', tribe: 'beast', bonus: 'attack', amount: 1, max: 2 },
};

function unitStats(key: string, color: Color, power: number, toughness: number): UnitStats {
  const range = RANGED[key] ?? 1;
  const p = Math.min(power, FLAT_BY_POWER.length - 1);
  // Flat damage is stored as 0 dice (count 0); ranged units trade a point of damage for safety.
  const atk: DiceFormula = DICE_ATTACKERS.has(key) ? DICE_BY_POWER[p] : { base: FLAT_BY_POWER[p], count: 0, sides: 4 };
  const attack = range > 1 ? { ...atk, base: Math.max(atk.count ? 0 : 1, atk.base - 1) } : atk;
  let speed = SPEED_BY_COLOR[color] + (FAST.has(key) ? 5 : 0) - (toughness >= 6 ? 5 : 0);
  speed = Math.max(5, Math.min(15, speed));
  const ability = ABILITIES[key];
  const terrain = TERRAIN[key];
  const [attackShape, minRange] = REACH[key] ?? [undefined, undefined];
  return {
    hp: toughness * 2 + 2,
    speed,
    range,
    attack,
    ...(ability ? { ability: { kind: ability[0], dice: { base: 0, count: ability[1], sides: ability[2] }, cost: ability[3] } } : {}),
    ...(terrain ? { terrain } : {}),
    ...(attackShape ? { attackShape } : {}),
    ...(minRange ? { minRange } : {}),
    ...(SYNERGIES[key] ? { synergy: SYNERGIES[key] } : {}),
  };
}

const creatures: CardDefinition[] = (Object.keys(rows) as Color[]).flatMap((color) =>
  rows[color].map(([code, name, cost, power, toughness, rarity, art, flavor]) => ({
    code: `${PREFIX[color]}-${code.slice(1)}`,
    name,
    type: 'creature' as const,
    colors: [color],
    manaCost: cost,
    manaValue: manaValueOf(cost),
    power,
    toughness,
    rarity,
    art,
    flavor,
    set: 'genesis' as const,
    tribe: TRIBE_BY_COLOR[color][Number(code.slice(1)) - 1],
    unit: unitStats(code, color, power, toughness),
  })),
);

// ------------------------------------------------------------------ spells (spec 008)

/** [code, name, cost, rarity, art, effect, dice "base+countdSides" or '', may hit the Nexus, flavor] */
type SpellRow = [string, string, string, Rarity, string, SpellEffect, string, boolean, string];

const spellRows: Record<Color, SpellRow[]> = {
  W: [
    ['S01', 'Mending Light', 'W', C, '✨', 'heal', '1+1d6', false, 'A touch of dawn closes any wound.'],
    ['S02', 'Aegis of Dawn', '1W', U, '🛡️', 'shield', '', false, 'For one night, nothing can reach you.'],
    ['S03', 'Holy Smite', '2W', C, '🌟', 'damage', '1+1d6', false, 'Judgment falls from a clear sky.'],
    ['S04', 'Banishing Ray', '3WW', R, '🔆', 'destroy', '', false, 'The light does not burn. It erases.'],
  ],
  U: [
    ['S01', 'Tidal Ward', '1U', C, '🫧', 'shield', '', false, 'Wrapped in the sea, untouchable.'],
    ['S02', 'Riptide Surge', 'U', C, '🌊', 'haste', '1+1d2', false, 'Ride the current, arrive before the enemy.'],
    ['S03', 'Frost Lance', '1U', C, '❄️', 'damage', '0+1d6', false, 'Cold, clean, and very sharp.'],
    ['S04', 'Arcane Focus', '1U', U, '🔮', 'empower', '0+1d6', false, 'See the weak point. Strike it.'],
  ],
  B: [
    ['S01', 'Dark Pact', 'B', C, '🩸', 'empower', '0+1d6', false, 'Power, for a small price. Paid later.'],
    ['S02', 'Soul Siphon', '1B', C, '👻', 'damage', '1+1d4', false, 'It drinks what makes you stand.'],
    ['S03', 'Shadow Step', 'B', U, '👤', 'haste', '1+1d2', false, 'Step into one shadow, out of another.'],
    ['S04', 'Doom', '2BB', R, '⚰️', 'destroy', '', false, 'Some names are written in the ledger early.'],
  ],
  R: [
    ['S01', 'Firebolt', 'R', C, '☄️', 'damage', '0+1d6', true, 'The simplest spell is also the most popular.'],
    ['S02', 'Battle Rage', 'R', C, '💢', 'empower', '0+1d6', false, 'Think later. Hit now.'],
    ['S03', 'Blazing Charge', '1R', C, '💨', 'haste', '1+1d2', false, 'Leave a trail of fire and confusion.'],
    ['S04', 'Fireball', '2RR', U, '💥', 'damage', '0+2d6', true, 'Subtlety was never invited.'],
  ],
  G: [
    ['S01', 'Wild Growth', 'G', C, '🌱', 'heal', '2+1d6', false, 'The forest mends its own.'],
    ['S02', 'Giant Strength', '1G', C, '💪', 'empower', '0+1d8', false, 'For one blow, the size of a mountain.'],
    ['S03', 'Barkskin', '1G', U, '🍂', 'shield', '', false, 'Skin like oak, patience like stone.'],
    ['S04', 'Stampede', '1G', C, '🐾', 'haste', '1+1d2', false, 'The herd moves, and so do you.'],
    ['S05', "Nature's Wrath", '3GG', R, '🌪️', 'damage', '1+2d6', false, 'The wild does not forgive.'],
  ],
};

export const parseDice = (notation: string): DiceFormula | undefined => {
  const m = notation.match(/^(\d+)\+(\d+)d(\d+)$/);
  return m ? { base: Number(m[1]), count: Number(m[2]), sides: Number(m[3]) as DiceSides } : undefined;
};

const spells: CardDefinition[] = (Object.keys(spellRows) as Color[]).flatMap((color) =>
  spellRows[color].map(([code, name, cost, rarity, art, effect, dice, nexus, flavor]) => {
    const formula = parseDice(dice);
    return {
      code: `${PREFIX[color]}-${code}`,
      name,
      type: 'spell' as const,
      colors: [color],
      manaCost: cost,
      manaValue: manaValueOf(cost),
      power: 0,
      toughness: 0,
      rarity,
      art,
      flavor,
      set: 'genesis' as const,
      spell: { effect, ...(formula ? { dice: formula } : {}), ...(nexus ? { nexus: true } : {}) },
    };
  }),
);

const land = (code: string, name: string, produces: Color, art: string, flavor: string): CardDefinition => ({
  code,
  name,
  type: 'land',
  colors: [produces],
  manaCost: '',
  manaValue: 0,
  power: 0,
  toughness: 0,
  rarity: 'common',
  produces,
  set: 'basic',
  art,
  flavor,
});

export const BASIC_LANDS: CardDefinition[] = [
  land('LND-W', 'Radiant Meadow', 'W', '🌼', 'Where the first dawn touched the earth.'),
  land('LND-U', 'Mistral Lagoon', 'U', '🏝️', 'Calm waters, deep secrets.'),
  land('LND-B', 'Hollow Bog', 'B', '🌑', 'Nothing that sinks here stays dead.'),
  land('LND-R', 'Cinder Peak', 'R', '⛰️', 'The mountain breathes fire every hundred years.'),
  land('LND-G', 'Verdant Grove', 'G', '🍃', 'Life finds a way, then takes over.'),
];

export const GENESIS_SET: CardDefinition[] = [...creatures, ...spells, ...BASIC_LANDS];

export const landCodeFor = (color: Color) => `LND-${color}`;
