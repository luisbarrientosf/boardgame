import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../shared/auth/auth-user';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { JwtAuthGuard } from '../../../shared/auth/jwt-auth.guard';
import { ProfileService } from '../application/profile.service';
import { CosmeticsDto, UpdateProfileDto } from './profile.dto';

@ApiTags('profile')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('profile')
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  /** Dice and card back the player has chosen. */
  @Get()
  mine(@CurrentUser() user: AuthUser): Promise<CosmeticsDto> {
    return this.profiles.cosmetics(user.id);
  }

  /** Changes the dice, the card back or both. Used by the matches that start from now on. */
  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto): Promise<CosmeticsDto> {
    return this.profiles.choose(user.id, dto);
  }
}
