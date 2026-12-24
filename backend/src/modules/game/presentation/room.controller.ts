import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../shared/auth/auth-user';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { JwtAuthGuard } from '../../../shared/auth/jwt-auth.guard';
import { RoomService, RoomSummary } from '../application/room.service';
import { CreateRoomDto, JoinRoomDto, MatchSummaryDto, RoomDto } from './room.dto';

const toDto = (r: RoomSummary): RoomDto => ({
  ...r,
  players: r.players.map(({ userId, username, deckName }) => ({ userId, username, deckName })),
});

@ApiTags('rooms')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class RoomController {
  constructor(private readonly rooms: RoomService) {}

  /** Rooms waiting for an opponent. */
  @Get('rooms')
  open(): RoomDto[] {
    return this.rooms.openRooms().map(toDto);
  }

  /** My waiting / in-progress rooms (to resume a game). */
  @Get('rooms/mine')
  mine(@CurrentUser() user: AuthUser): RoomDto[] {
    return this.rooms.myRooms(user.id).map(toDto);
  }

  @Post('rooms')
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateRoomDto): Promise<RoomDto> {
    return toDto(await this.rooms.create(user, dto.deckId, dto.boardSize));
  }

  /** Start a match against the built-in bot (starts immediately). */
  @Post('rooms/bot')
  async vsBot(@CurrentUser() user: AuthUser, @Body() dto: CreateRoomDto): Promise<RoomDto> {
    return toDto(await this.rooms.createVsBot(user, dto.deckId, dto.boardSize));
  }

  /** Join with a deck; the game starts immediately when the second player joins. */
  @Post('rooms/:code/join')
  @HttpCode(200)
  async join(@CurrentUser() user: AuthUser, @Param('code') code: string, @Body() dto: JoinRoomDto): Promise<RoomDto> {
    return toDto(await this.rooms.join(user, code.toUpperCase(), dto.deckId));
  }

  /** Close my waiting room. */
  @Delete('rooms/:code')
  @HttpCode(204)
  leave(@CurrentUser() user: AuthUser, @Param('code') code: string): void {
    this.rooms.leave(user, code.toUpperCase());
  }

  /** My last 20 finished matches. */
  @Get('matches')
  history(@CurrentUser() user: AuthUser): Promise<MatchSummaryDto[]> {
    return this.rooms.history(user.id);
  }
}
