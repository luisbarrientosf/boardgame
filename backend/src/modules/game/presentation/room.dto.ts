import { IsUUID } from 'class-validator';

export class CreateRoomDto {
  @IsUUID() deckId: string;
}
export class JoinRoomDto {
  @IsUUID() deckId: string;
}
export class RoomPlayerDto {
  userId: string;
  username: string;
  deckName: string;
}
export class RoomDto {
  /** 6-character join code */
  code: string;
  hostId: string;
  /** waiting | playing | finished */
  status: string;
  players: RoomPlayerDto[];
  gameId: string | null;
  createdAt: number;
  /** True for matches against the built-in bot */
  vsBot?: boolean;
}
export class MatchSummaryDto {
  gameId: string;
  roomCode: string;
  players: RoomPlayerDto[];
  winnerId: string | null;
  endReason: string | null;
  turns: number;
  startedAt: Date;
  finishedAt: Date | null;
}
