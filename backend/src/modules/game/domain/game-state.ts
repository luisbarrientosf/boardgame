import { Color } from '../../catalog/domain/card';
import { TerrainMap } from './board-geometry';

/**
 * Turn structure (spec 007): untap + draw happen automatically at turn start,
 * then a single main phase where the active player deploys, moves, attacks and uses abilities.
 */
export type Phase = 'main';
export type ManaPool = Record<Color, number>;

export interface Square {
  x: number;
  y: number;
}

export interface CardInstance {
  /** Unique instance id within a game */
  iid: string;
  code: string;
  /** Lands only */
  tapped: boolean;
  /** Deployed this turn: cannot move or attack */
  summoningSick: boolean;
  /** Creatures on the board: position, null for lands / off-board cards */
  pos: Square | null;
  /** Creatures: current hit points */
  hp: number;
  /** Squares of movement left this turn */
  movesLeft: number;
  attacked: boolean;
  abilityUsed: boolean;
  /** Extra attack dice granted by empower_attack for the next attack this turn */
  bonusDice: { count: number; sides: number }[];
  /** Immune to damage and enemy spells until the start of its owner's next turn (spec 008) */
  shielded?: boolean;
}

export interface PlayerState {
  id: string;
  username: string;
  deckName: string;
  /** Nexus hit points */
  life: number;
  nexus: Square;
  /** Row the player deploys from (0 or 8) */
  homeRow: number;
  library: CardInstance[];
  hand: CardInstance[];
  /** Lands (off board) and creatures (on board, with pos) */
  battlefield: CardInstance[];
  graveyard: CardInstance[];
  manaPool: ManaPool;
  landPlayed: boolean;
}

export type LogType = 'turn' | 'land' | 'mana' | 'cast' | 'spell' | 'move' | 'attack' | 'ability' | 'damage' | 'death' | 'draw' | 'phase' | 'end';

export interface LogEntry {
  seq: number;
  at: number;
  playerId: string | null;
  type: LogType;
  message: string;
}

/** Last dice roll, so clients can animate it. */
export interface DiceRoll {
  seq: number;
  playerId: string;
  /** Unit that rolled (for spells: the target unit, or the spell card when it hits a Nexus) */
  iid: string;
  kind: 'attack' | 'heal' | 'empower_move' | 'spell';
  /** Spell rolls: card code of the spell */
  spell?: string;
  formula: string;
  rolls: number[];
  base: number;
  total: number;
  /** Attack / spell target */
  target?: Square;
}

export interface GameState {
  id: string;
  players: [PlayerState, PlayerState];
  activeIndex: 0 | 1;
  turn: number;
  phase: Phase;
  status: 'playing' | 'finished';
  winnerId: string | null;
  endReason: string | null;
  log: LogEntry[];
  lastRoll: DiceRoll | null;
  /** terrain[y][x] (spec 008). Missing on games saved before terrain existed: all plains. */
  terrain?: TerrainMap;
  /** Incremented after every applied action (optimistic concurrency / client sync). */
  version: number;
  startedAt: number;
  /** When the current turn began (match/turn clock, spec 007). Missing on older saved games. */
  turnStartedAt?: number;
  /** When the game ended: the match clock stops there. */
  finishedAt?: number;
}

export type GameAction =
  | { type: 'play_land'; iid: string }
  | { type: 'tap_land'; iid: string }
  | { type: 'cast'; iid: string; x: number; y: number }
  | { type: 'move'; iid: string; x: number; y: number }
  | { type: 'attack'; iid: string; x: number; y: number }
  | { type: 'ability'; iid: string }
  | { type: 'end_turn' }
  | { type: 'concede' };

export const BOARD_SIZE = 9;
export const NEXUS_HP = 25;
export const STARTING_HAND = 7;
export const DEPLOY_DEPTH = 2;
export const emptyPool = (): ManaPool => ({ W: 0, U: 0, B: 0, R: 0, G: 0 });
