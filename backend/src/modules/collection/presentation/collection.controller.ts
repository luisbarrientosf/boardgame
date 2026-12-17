import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../shared/auth/auth-user';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { JwtAuthGuard } from '../../../shared/auth/jwt-auth.guard';
import { CollectionService } from '../application/collection.service';

export class OwnedCardDto {
  cardCode: string;
  quantity: number;
}
export class CollectionResponseDto {
  coins: number;
  /** Basic lands are not listed: they are free and unlimited in deck building. */
  cards: OwnedCardDto[];
}

@ApiTags('collection')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('collection')
export class CollectionController {
  constructor(private readonly collection: CollectionService) {}

  /** My cards and coin balance. */
  @Get()
  async get(@CurrentUser() user: AuthUser): Promise<CollectionResponseDto> {
    const [coins, cards] = await Promise.all([this.collection.balance(user.id), this.collection.collection(user.id)]);
    return { coins, cards };
  }
}
