import { CardDefinition, Color, manaValueOf, Rarity } from './card';

/**
 * "Genesis" set — 60 invented creatures (12 per color) + 5 basic lands.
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
  ],
};

const PREFIX: Record<Color, string> = { W: 'DAW', U: 'TID', B: 'DSK', R: 'EMB', G: 'WLD' };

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
  })),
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

export const GENESIS_SET: CardDefinition[] = [...creatures, ...BASIC_LANDS];

export const landCodeFor = (color: Color) => `LND-${color}`;
