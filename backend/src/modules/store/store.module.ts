import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { CollectionModule } from '../collection/collection.module';
import { StoreService } from './application/store.service';
import { PackRepository } from './domain/pack';
import { PrismaPackRepository } from './infrastructure/prisma-pack.repository';
import { StoreController } from './presentation/store.controller';

@Module({
  imports: [CatalogModule, CollectionModule],
  controllers: [StoreController],
  providers: [StoreService, { provide: PackRepository, useClass: PrismaPackRepository }],
})
export class StoreModule {}
