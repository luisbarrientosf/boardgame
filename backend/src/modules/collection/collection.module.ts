import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { CollectionService } from './application/collection.service';
import { CardOwnershipRepository, WalletRepository } from './domain/ports';
import { PrismaCardOwnershipRepository, PrismaWalletRepository } from './infrastructure/prisma-repositories';
import { CollectionController } from './presentation/collection.controller';

@Module({
  imports: [CatalogModule],
  controllers: [CollectionController],
  providers: [
    CollectionService,
    { provide: WalletRepository, useClass: PrismaWalletRepository },
    { provide: CardOwnershipRepository, useClass: PrismaCardOwnershipRepository },
  ],
  exports: [CollectionService],
})
export class CollectionModule {}
