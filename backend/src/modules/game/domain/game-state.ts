import { Color } from '../../catalog/domain/card';

/**
 * Turn structure (MVP): untap + draw happen automatically at turn start.
 *  main1 -> attack (declare attackers) -> block (defender declares blockers, damage resolves) -> main2 -> next turn
 */
export type Phase = 'main1' | 'attack' | 'block' | 'main2';
export type ManaPool = Record<Color, number>;

export interface CardInstance {
  /** Unique instance id within a game */
  iid: string;
  code: string;
  tapped: boolean;
  /** Creature came under control this turn: cannot attack */
  summoningSick: boolean;
  damage: number;
  attacking: boolean;
  /** iid of the attacker this creature blocks */
  blocking: string | null;
}

export interface PlayerState {
  id: string;
  username: string;
  deckName: string;
  life: number;
  library: CardInstance[];
  hand: CardInstance[];
  battlefield: CardInstance[];
  graveyard: CardInstance[];
  manaPool: ManaPool;
  landPlayed: boolean;
}

export type LogType = 'turn' | 'land' | 'mana' | 'cast' | 'attack' | 'block' | 'damage' | 'death' | 'draw' | 'phase' | 'end';

export interface LogEntry {
  seq: number;
  at: number;
  playerId: string | null;
  type: LogType;
  message: string;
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
  /** Incremented after every applied action (optimistic concurrency / client sync). */
  version: number;
  startedAt: number;
}

export type GameAction =
  | { type: 'play_land'; iid: string }
  | { type: 'tap_land'; iid: string }
  | { type: 'cast'; iid: string }
  | { type: 'declare_attackers'; attackers: string[] }
  | { type: 'declare_blockers'; blocks: { blocker: string; attacker: string }[] }
  | { type: 'next_phase' }
  | { type: 'concede' };

export const STARTING_LIFE = 20;
export const STARTING_HAND = 7;
export const emptyPool = (): ManaPool => ({ W: 0, U: 0, B: 0, R: 0, G: 0 });
