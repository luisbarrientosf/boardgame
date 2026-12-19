import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { CollectionModule } from '../collection/collection.module';
import { DeckGiftService } from './application/deck-gift.service';
import { DeckService } from './application/deck.service';
import { DeckGiftRepository, DeckRepository } from './domain/deck';
import { PrismaDeckGiftRepository } from './infrastructure/prisma-deck-gift.repository';
import { PrismaDeckRepository } from './infrastructure/prisma-deck.repository';
import { DeckController } from './presentation/deck.controller';

@Module({
  imports: [CatalogModule, CollectionModule],
  controllers: [DeckController],
  providers: [
    DeckService,
    DeckGiftService,
    { provide: DeckRepository, useClass: PrismaDeckRepository },
    { provide: DeckGiftRepository, useClass: PrismaDeckGiftRepository },
  ],
  exports: [DeckService],
})
export class DecksModule {}
