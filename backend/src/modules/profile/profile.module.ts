import { Module } from '@nestjs/common';
import { ProfileService } from './application/profile.service';
import { ProfileRepository } from './domain/ports';
import { PrismaProfileRepository } from './infrastructure/prisma-profile.repository';
import { ProfileController } from './presentation/profile.controller';

/** Player profile: the look of their dice and cards (spec 011). */
@Module({
  controllers: [ProfileController],
  providers: [ProfileService, { provide: ProfileRepository, useClass: PrismaProfileRepository }],
  exports: [ProfileService],
})
export class ProfileModule {}
