import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { CosmeticsDto } from '../../profile/presentation/profile.dto';
import { BOARD_SIZES } from '../domain/game-state';

export class CreateRoomDto {
  @IsUUID() deckId: string;
  /** Squares per side: 5, 7 (default), 9 or 11 */
  @IsOptional() @IsIn(BOARD_SIZES) boardSize?: number;
}
export class JoinRoomDto {
  @IsUUID() deckId: string;
}
export class RoomPlayerDto {
  userId: string;
  username: string;
  deckName: string;
  /** Dice and card back of this player; missing on old matches */
  cosmetics?: CosmeticsDto;
}
export class RoomDto {
  /** 6-character join code */
  code: string;
  hostId: string;
  /** waiting | playing | finished */
  status: string;
  players: RoomPlayerDto[];
  gameId: string | null;
  /** Squares per side */
  boardSize?: number;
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
