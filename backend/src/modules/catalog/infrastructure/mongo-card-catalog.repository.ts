import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CardDefinition } from '../domain/card';
import { CardCatalogRepository } from '../domain/card-catalog.repository';
import { CardDocument } from './card.schema';

@Injectable()
export class MongoCardCatalogRepository extends CardCatalogRepository {
  constructor(@InjectModel(CardDocument.name) private readonly model: Model<CardDocument>) {
    super();
  }

  async upsertMany(cards: CardDefinition[]): Promise<void> {
    await this.model.bulkWrite(
      cards.map((card) => ({ updateOne: { filter: { code: card.code }, update: { $set: card }, upsert: true } })),
    );
  }

  async findAll(): Promise<CardDefinition[]> {
    return this.model.find({}, { _id: 0 }).lean<CardDefinition[]>().exec();
  }
}
