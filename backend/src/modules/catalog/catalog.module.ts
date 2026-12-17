import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogService } from './application/catalog.service';
import { CardCatalogRepository } from './domain/card-catalog.repository';
import { CardDocument, CardSchema } from './infrastructure/card.schema';
import { MongoCardCatalogRepository } from './infrastructure/mongo-card-catalog.repository';
import { CatalogController } from './presentation/catalog.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: CardDocument.name, schema: CardSchema }])],
  controllers: [CatalogController],
  providers: [CatalogService, { provide: CardCatalogRepository, useClass: MongoCardCatalogRepository }],
  exports: [CatalogService],
})
export class CatalogModule {}
