export type Color = 'W' | 'U' | 'B' | 'R' | 'G';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';

export interface Card {
  code: string;
  name: string;
  type: 'creature' | 'land' | 'spell' | 'artifact' | 'weapon';
  colors: Color[];
  manaCost: string;
  manaValue: number;
  power: number;
  toughness: number;
  rarity: Rarity;
  produces?: Color;
  flavor: string;
  art: string;
  /** Expansion (spec 010) */
  set?: 'genesis' | 'sakura' | 'basic';
  /** Creatures only: used by synergies */
  tribe?: Tribe;
  /** Creatures and artifacts */
  unit?: UnitStats;
  /** Spells only (spec 008) */
  spell?: SpellStats;
  /** Artifacts only */
  aura?: Aura;
  /** Weapons only */
  weapon?: WeaponStats;
}

export type Tribe = 'warrior' | 'mage' | 'beast' | 'spirit' | 'undead' | 'dragon' | 'construct' | 'samurai' | 'ninja' | 'yokai';
/** rush: may move the turn it enters. ambush: may attack the turn it enters. */
export type Keyword = 'rush' | 'ambush';

export interface Aura {
  kind: 'attack' | 'guard' | 'heal' | 'speed' | 'weaken';
  amount: number;
  /** Steps (Manhattan distance) */
  radius: number;
}
export interface WeaponStats {
  attack?: number;
  hp?: number;
  range?: number;
  speed?: number;
  guard?: number;
  keyword?: Keyword;
}
export interface Synergy {
  kind: 'lord' | 'swarm';
  tribe: Tribe;
  bonus: 'attack' | 'guard';
  amount: number;
  max?: number;
}
export interface DrawTrigger {
  on: 'deploy' | 'kill' | 'nexus_hit' | 'death';
  amount: number;
}

export type Terrain = 'plains' | 'forest' | 'sand' | 'river' | 'mountain';
export type TerrainPerk = 'attack' | 'guard' | 'range';
export type SpellEffect = 'damage' | 'destroy' | 'heal' | 'empower' | 'haste' | 'shield' | 'draw' | 'disarm' | 'root' | 'stun';

export interface SpellStats {
  effect: SpellEffect;
  dice?: DiceFormula;
  /** damage only: may also hit the enemy Nexus */
  nexus?: boolean;
  /** draw only */
  amount?: number;
}

export interface DiceFormula {
  base: number;
  count: number;
  sides: number;
}

export type AbilityKind = 'heal' | 'empower_attack' | 'empower_move' | 'draw' | 'shield' | 'mend' | 'root' | 'disarm';

export interface UnitAbility {
  kind: AbilityKind;
  dice: DiceFormula;
  cost: string;
  range?: number;
}
export interface UnitStats {
  hp: number;
  /** Feet, 1 square = 5 ft */
  speed: number;
  /** Max attack distance (1 = melee); diamond pattern unless attackShape says otherwise */
  range: number;
  attackShape?: 'line' | 'diagonal';
  /** 2 = cannot hit adjacent squares */
  minRange?: number;
  attack: DiceFormula;
  /** `range` only on abilities with a target (mend, root, disarm) */
  ability?: UnitAbility;
  /** Home terrain: pays 1 to enter it, perk while standing on it (spec 008) */
  terrain?: { type: Terrain; perk: TerrainPerk };
  keywords?: Keyword[];
  synergy?: Synergy;
  draw?: DrawTrigger;
}

export interface User {
  id: string;
  email: string;
  username: string;
  /** Shows the admin panel; the server checks it on every request */
  isAdmin?: boolean;
}

/** Looks of the profile (spec 011); same ids as the backend's cosmetics.ts */
export type DiceSkinId = 'nexus' | 'obsidian' | 'ivory' | 'jade' | 'lava' | 'frost' | 'sakura' | 'cosmos';
export type CardBackId = 'classic' | 'dragon' | 'moon' | 'tide' | 'forest' | 'sun' | 'sakura' | 'clockwork';
export interface Cosmetics {
  diceSkin: DiceSkinId;
  cardBack: CardBackId;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface DeckEntry {
  cardCode: string;
  quantity: number;
}

export interface Deck {
  id: string;
  name: string;
  cards: DeckEntry[];
  valid: boolean;
  cardCount: number;
  landCount: number;
  issues: string[];
}

export interface PackType {
  id: string;
  name: string;
  description: string;
  price: number;
}

export interface Pack {
  id: string;
  packType: string;
  purchasedAt: string;
}

export interface RoomPlayer {
  userId: string;
  username: string;
  deckName: string;
  /** Dice and card back; missing on rooms from before spec 011 */
  cosmetics?: Cosmetics;
}

export interface Room {
  code: string;
  hostId: string;
  status: 'waiting' | 'playing' | 'finished';
  players: RoomPlayer[];
  gameId: string | null;
  createdAt: number;
  vsBot?: boolean;
  boardSize?: number;
}

export type Phase = 'main1' | 'combat' | 'main2';
export type ManaPool = Record<Color, number>;

export interface Square {
  x: number;
  y: number;
}

export interface CardInstance {
  iid: string;
  code: string;
  tapped: boolean;
  summoningSick: boolean;
  pos: Square | null;
  hp: number;
  movesLeft: number;
  attacked: boolean;
  abilityUsed: boolean;
  bonusDice: { count: number; sides: number }[];
  /** Immune until its owner's next turn (spec 008) */
  shielded?: boolean;
  /** Weapon it carries (spec 010) */
  weapon?: { iid: string; code: string } | null;
  /** Units on the board: current stats, with weapon, auras, synergies and terrain */
  live?: LiveStats;
  /** Cannot move for now */
  rooted?: boolean;
  /** Its attacks are cancelled for now */
  disarmed?: boolean;
}

export interface StatSource {
  code: string;
  kind: 'weapon' | 'aura' | 'synergy';
  bonus: 'attack' | 'guard' | 'hp' | 'range' | 'speed';
  amount: number;
}
export interface LiveStats {
  maxHp: number;
  /** Flat damage added to its attack (may be negative) */
  attack: number;
  guard: number;
  range: number;
  /** Squares per turn */
  speed: number;
  perk: TerrainPerk | null;
  keywords: Keyword[];
  sources: StatSource[];
}

/** An announced attack that has not resolved yet (spec 010). */
export interface DeclaredAttack {
  iid: string;
  target: Square;
  /** Unit under attack, or 'nexus' */
  victim: string;
}

export interface PlayerView {
  id: string;
  username: string;
  deckName: string;
  /** Nexus HP */
  life: number;
  nexus: Square;
  homeRow: number;
  libraryCount: number;
  handCount: number;
  battlefield: CardInstance[];
  graveyard: CardInstance[];
  manaPool: ManaPool;
  landPlayed: boolean;
}

export interface LogEntry {
  seq: number;
  at: number;
  playerId: string | null;
  type: string;
  /** Text template and its values (see shared/i18n/log.ts) */
  key?: string;
  params?: Record<string, string | number>;
  /** Games from before spec 010 */
  message?: string;
}

export interface DiceRoll {
  seq: number;
  playerId: string;
  iid: string;
  kind: 'attack' | 'heal' | 'mend' | 'empower_move' | 'spell';
  /** Spell rolls: card code of the spell */
  spell?: string;
  formula: string;
  rolls: number[];
  base: number;
  total: number;
  target?: Square;
}

export interface GameView {
  id: string;
  turn: number;
  /** Squares per side */
  size: number;
  phase: Phase;
  attacks: DeclaredAttack[];
  /** The declared attacks are being resolved: nobody can act */
  resolving: boolean;
  /** Clock of the player the game waits on; null when there is none */
  timer: { kind: 'turn' | 'response'; deadline: number; limitMs: number } | null;
  status: 'playing' | 'finished';
  winnerId: string | null;
  endReason: string | null;
  activePlayerId: string;
  awaitingPlayerId: string | null;
  version: number;
  you: PlayerView & { hand: CardInstance[] };
  opponent: PlayerView;
  log: LogEntry[];
  lastRoll: DiceRoll | null;
  /** terrain[y][x]; null on games started before terrain existed (all plains) */
  terrain: Terrain[][] | null;
  /** Match clock (epoch ms): start, current turn start, end (null while playing) and the server's clock when sent */
  clock: { startedAt: number; turnStartedAt: number; finishedAt: number | null; serverNow: number };
}

export type GameAction =
  | { type: 'play_land' | 'tap_land' | 'cancel_attack'; iid: string }
  | { type: 'ability'; iid: string; x?: number; y?: number }
  | { type: 'cast' | 'move' | 'attack'; iid: string; x: number; y: number }
  | { type: 'combat' | 'pass' | 'end_turn' }
  | { type: 'concede' };

export interface MatchSummary {
  gameId: string;
  roomCode: string;
  players: RoomPlayer[];
  winnerId: string | null;
  endReason: string | null;
  turns: number;
  finishedAt: string | null;
}
