import { Color } from '../../catalog/domain/card';
import { TerrainMap } from './board-geometry';

/**
 * Turn structure (spec 010): untap + draw happen automatically at turn start, then
 * main1 (cards, movement, attack declarations) → combat (responses with priority, then attacks resolve) → main2 (cards, movement).
 */
export type Phase = 'main1' | 'combat' | 'main2';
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
  /** Creatures and artifacts on the board: position, null for lands / off-board cards */
  pos: Square | null;
  /** Creatures and artifacts: current hit points */
  hp: number;
  /** Squares of movement left this turn */
  movesLeft: number;
  attacked: boolean;
  abilityUsed: boolean;
  /** Extra attack dice granted by empower_attack for the next attack this turn */
  bonusDice: { count: number; sides: number }[];
  /** Immune to damage and enemy spells until the start of its owner's next turn (spec 008) */
  shielded?: boolean;
  /** Weapon it carries (spec 010) */
  weapon?: { iid: string; code: string } | null;
  /** Its attacks are cancelled until the end of this turn number (spec 010) */
  disarmedUntil?: number;
  /** Cannot move until the end of this turn number (spec 010) */
  rootedUntil?: number;
}

export interface PlayerState {
  id: string;
  username: string;
  deckName: string;
  /** Nexus hit points */
  life: number;
  nexus: Square;
  /** Row the player deploys from (0 or the last one) */
  homeRow: number;
  library: CardInstance[];
  hand: CardInstance[];
  /** Lands (off board), creatures and artifacts (on board, with pos) */
  battlefield: CardInstance[];
  graveyard: CardInstance[];
  manaPool: ManaPool;
  landPlayed: boolean;
}

export type LogType = 'equip' | 'artifact' | 'deny' | 'turn' | 'land' | 'mana' | 'cast' | 'spell' | 'move' | 'attack' | 'ability' | 'damage' | 'death' | 'draw' | 'phase' | 'end';

export interface LogEntry {
  seq: number;
  at: number;
  playerId: string | null;
  type: LogType;
  /** Message template on the client, e.g. "move" */
  key: string;
  /** Values of the template. A string starting with "#" is a card code. */
  params: Record<string, string | number>;
  /** Only on games saved before spec 010 */
  message?: string;
}

/** An attack announced in main 1, waiting for the combat to resolve (spec 010). */
export interface DeclaredAttack {
  /** Attacking unit */
  iid: string;
  target: Square;
  /** Unit under attack, or 'nexus' */
  victim: string;
}

/** Last dice roll, so clients can animate it. */
export interface DiceRoll {
  seq: number;
  playerId: string;
  /** Unit that rolled (for spells: the target unit, or the spell card when it hits a Nexus) */
  iid: string;
  kind: 'attack' | 'heal' | 'mend' | 'empower_move' | 'spell';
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
  /** Squares per side (spec 010) */
  size: number;
  players: [PlayerState, PlayerState];
  activeIndex: 0 | 1;
  turn: number;
  phase: Phase;
  /** Attacks of this turn that have not resolved yet, in order */
  attacks: DeclaredAttack[];
  /** Combat only: who may respond, and how many passes in a row there have been */
  priority: { playerId: string; passes: number } | null;
  /** Both players passed: attacks are resolving one by one */
  resolving: boolean;
  /** When the player the game waits on runs out of time (epoch ms) */
  deadline: number | null;
  /** Turn time left when the combat started */
  turnLeftMs?: number;
  status: 'playing' | 'finished';
  winnerId: string | null;
  /** nexus | concede | library (plain English text on old games) */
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
  | { type: 'cancel_attack'; iid: string }
  | { type: 'ability'; iid: string; x?: number; y?: number }
  /** Main 1 → combat, with the declared attacks */
  | { type: 'combat' }
  /** Combat: give up priority */
  | { type: 'pass' }
  | { type: 'end_turn' }
  | { type: 'concede' };

export const BOARD_SIZES = [5, 7, 9, 11] as const;
export const DEFAULT_BOARD_SIZE = 7;
export const MAX_BOARD_SIZE = 11;
/** Turn clock, response clock, and the least a player gets back after a combat (spec 010) */
export const TURN_MS = 90_000;
export const RESPONSE_MS = 20_000;
export const MIN_AFTER_COMBAT_MS = 15_000;
/** What one attack takes to play on the clients: it does not count against anybody's clock */
export const STRIKE_MS = 2_600;
export const NEXUS_HP = 25;
export const STARTING_HAND = 7;
export const DEPLOY_DEPTH = 2;
export const emptyPool = (): ManaPool => ({ W: 0, U: 0, B: 0, R: 0, G: 0 });
