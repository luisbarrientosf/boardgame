export type Color = 'W' | 'U' | 'B' | 'R' | 'G';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';

export interface Card {
  code: string;
  name: string;
  type: 'creature' | 'land' | 'spell';
  colors: Color[];
  manaCost: string;
  manaValue: number;
  power: number;
  toughness: number;
  rarity: Rarity;
  produces?: Color;
  flavor: string;
  art: string;
  unit?: UnitStats;
  /** Spells only (spec 008) */
  spell?: SpellStats;
}

export type Terrain = 'plains' | 'forest' | 'sand' | 'river' | 'mountain';
export type TerrainPerk = 'attack' | 'guard' | 'range';
export type SpellEffect = 'damage' | 'destroy' | 'heal' | 'empower' | 'haste' | 'shield';

export interface SpellStats {
  effect: SpellEffect;
  dice?: DiceFormula;
  /** damage only: may also hit the enemy Nexus */
  nexus?: boolean;
}

export interface DiceFormula {
  base: number;
  count: number;
  sides: number;
}

export type AbilityKind = 'heal' | 'empower_attack' | 'empower_move';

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
  ability?: { kind: AbilityKind; dice: DiceFormula; cost: string };
  /** Home terrain: pays 1 to enter it, perk while standing on it (spec 008) */
  terrain?: { type: Terrain; perk: TerrainPerk };
}

export interface User {
  id: string;
  email: string;
  username: string;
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
}

export interface Room {
  code: string;
  hostId: string;
  status: 'waiting' | 'playing' | 'finished';
  players: RoomPlayer[];
  gameId: string | null;
  createdAt: number;
  vsBot?: boolean;
}

export type Phase = 'main';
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
  message: string;
}

export interface DiceRoll {
  seq: number;
  playerId: string;
  iid: string;
  kind: 'attack' | 'heal' | 'empower_move' | 'spell';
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
  phase: Phase;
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
  clock?: { startedAt: number; turnStartedAt: number; finishedAt: number | null; serverNow: number };
}

export type GameAction =
  | { type: 'play_land' | 'tap_land' | 'ability'; iid: string }
  | { type: 'cast' | 'move' | 'attack'; iid: string; x: number; y: number }
  | { type: 'end_turn' }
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
