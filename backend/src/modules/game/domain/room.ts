import type { Cosmetics } from '../../profile/domain/cosmetics';
import { GameState } from './game-state';

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface RoomPlayer {
  userId: string;
  username: string;
  deckId: string;
  deckName: string;
  /** Dice and card back both players see (spec 011). Missing on older rooms: the default look */
  cosmetics?: Cosmetics;
}

export interface Room {
  code: string;
  hostId: string;
  status: RoomStatus;
  players: RoomPlayer[];
  createdAt: number;
  /** Match against the built-in bot (spec 006) */
  vsBot?: boolean;
  /** Squares per side, chosen by the host (spec 010) */
  boardSize?: number;
}

export const ROOM_UPDATED = 'room.updated';
export const LOBBY_UPDATED = 'lobby.updated';
export interface RoomUpdatedEvent {
  code: string;
}

/** Port: durable record of matches (snapshots + append-only action log). */
export abstract class MatchStore {
  abstract saveSnapshot(room: Room, state: GameState): Promise<void>;
  abstract appendEvent(gameId: string, version: number, playerId: string, action: unknown): Promise<void>;
  abstract loadUnfinished(): Promise<{ room: Room; state: GameState }[]>;
  abstract history(userId: string, limit: number): Promise<MatchSummary[]>;
}

export interface MatchSummary {
  gameId: string;
  roomCode: string;
  players: { userId: string; username: string; deckName: string }[];
  winnerId: string | null;
  endReason: string | null;
  turns: number;
  startedAt: Date;
  finishedAt: Date | null;
}
