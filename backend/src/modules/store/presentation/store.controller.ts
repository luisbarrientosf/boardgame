import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import { AuthUser } from '../../../shared/auth/auth-user';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { JwtAuthGuard } from '../../../shared/auth/jwt-auth.guard';
import { CardDto } from '../../catalog/presentation/card.dto';
import { StoreService } from '../application/store.service';

export class PackTypeDto {
  id: string;
  name: string;
  description: string;
  price: number;
}
export class PackDto {
  id: string;
  packType: string;
  purchasedAt: Date;
}
export class BuyPackDto {
  /** How many packs to buy (1-10) */
  @IsInt() @Min(1) @Max(10) quantity: number = 1;
}
export class BuyPackResponseDto {
  packs: PackDto[];
  coins: number;
}
export class OpenPackResponseDto {
  cards: CardDto[];
  /** Aligned with `cards`: true for the first copy of a card the player did not own before opening */
  newCards: boolean[];
}

@ApiTags('store')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('store')
export class StoreController {
  constructor(private readonly store: StoreService) {}

  @Get('pack-types')
  packTypes(): PackTypeDto[] {
    return this.store.packTypes().map(({ id, name, description, price }) => ({ id, name, description, price }));
  }

  @Post('pack-types/:packTypeId/buy')
  async buy(@CurrentUser() user: AuthUser, @Param('packTypeId') packTypeId: string, @Body() dto: BuyPackDto): Promise<BuyPackResponseDto> {
    const { packs, coins } = await this.store.buy(user.id, packTypeId, dto.quantity ?? 1);
    return { coins, packs: packs.map(({ id, packType, purchasedAt }) => ({ id, packType, purchasedAt })) };
  }

  /** My unopened packs. */
  @Get('packs')
  async inventory(@CurrentUser() user: AuthUser): Promise<PackDto[]> {
    return (await this.store.inventory(user.id)).map(({ id, packType, purchasedAt }) => ({ id, packType, purchasedAt }));
  }

  @Post('packs/:packId/open')
  async open(@CurrentUser() user: AuthUser, @Param('packId', ParseUUIDPipe) packId: string): Promise<OpenPackResponseDto> {
    return this.store.open(user.id, packId);
  }
}
