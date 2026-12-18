export type Color = 'W' | 'U' | 'B' | 'R' | 'G';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';

export interface Card {
  code: string;
  name: string;
  type: 'creature' | 'land';
  colors: Color[];
  manaCost: string;
  manaValue: number;
  power: number;
  toughness: number;
  rarity: Rarity;
  produces?: Color;
  flavor: string;
  art: string;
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

export type Phase = 'main1' | 'attack' | 'block' | 'main2';
export type ManaPool = Record<Color, number>;

export interface CardInstance {
  iid: string;
  code: string;
  tapped: boolean;
  summoningSick: boolean;
  damage: number;
  attacking: boolean;
  blocking: string | null;
}

export interface PlayerView {
  id: string;
  username: string;
  deckName: string;
  life: number;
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
}

export type GameAction =
  | { type: 'play_land' | 'tap_land' | 'cast'; iid: string }
  | { type: 'declare_attackers'; attackers: string[] }
  | { type: 'declare_blockers'; blocks: { blocker: string; attacker: string }[] }
  | { type: 'next_phase' }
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
