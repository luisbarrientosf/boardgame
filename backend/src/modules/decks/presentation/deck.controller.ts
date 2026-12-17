import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../shared/auth/auth-user';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { JwtAuthGuard } from '../../../shared/auth/jwt-auth.guard';
import { DeckService, DeckView } from '../application/deck.service';
import { DeckDto, SaveDeckDto } from './deck.dto';

const toDto = ({ userId: _userId, ...deck }: DeckView): DeckDto => deck;

@ApiTags('decks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('decks')
export class DeckController {
  constructor(private readonly decks: DeckService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser): Promise<DeckDto[]> {
    return (await this.decks.list(user.id)).map(toDto);
  }

  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<DeckDto> {
    return toDto(await this.decks.get(user.id, id));
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: SaveDeckDto): Promise<DeckDto> {
    return toDto(await this.decks.create(user.id, dto.name, dto.cards));
  }

  @Put(':id')
  async update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveDeckDto): Promise<DeckDto> {
    return toDto(await this.decks.update(user.id, id, dto.name, dto.cards));
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.decks.delete(user.id, id);
  }
}
