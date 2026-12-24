import { Module } from '@nestjs/common';
import { CollectionModule } from '../collection/collection.module';
import { IdentityModule } from '../identity/identity.module';
import { AdminController } from './presentation/admin.controller';
import { AdminGuard } from './presentation/admin.guard';

/** Tools for the game's administrator (spec 010). */
@Module({
  imports: [IdentityModule, CollectionModule],
  controllers: [AdminController],
  providers: [AdminGuard],
})
export class AdminModule {}
