import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { CollectionModule } from '../collection/collection.module';
import { DeckService } from './application/deck.service';
import { DeckRepository } from './domain/deck';
import { PrismaDeckRepository } from './infrastructure/prisma-deck.repository';
import { DeckController } from './presentation/deck.controller';

@Module({
  imports: [CatalogModule, CollectionModule],
  controllers: [DeckController],
  providers: [DeckService, { provide: DeckRepository, useClass: PrismaDeckRepository }],
  exports: [DeckService],
})
export class DecksModule {}
