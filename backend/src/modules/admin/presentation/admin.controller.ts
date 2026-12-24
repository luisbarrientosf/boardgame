import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../shared/auth/auth-user';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { JwtAuthGuard } from '../../../shared/auth/jwt-auth.guard';
import { CollectionService } from '../../collection/application/collection.service';
import { AddCoinsDto, CoinsDto } from './admin.dto';
import { AdminGuard } from './admin.guard';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly collection: CollectionService) {}

  /** Adds coins to the administrator's own wallet. */
  @Post('coins')
  @HttpCode(200)
  async addCoins(@CurrentUser() user: AuthUser, @Body() dto: AddCoinsDto): Promise<CoinsDto> {
    await this.collection.credit(user.id, dto.amount);
    return { coins: await this.collection.balance(user.id) };
  }
}
