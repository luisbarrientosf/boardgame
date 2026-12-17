import { CardDefinition } from './card';

/** Port: persistent storage of card definitions. */
export abstract class CardCatalogRepository {
  abstract upsertMany(cards: CardDefinition[]): Promise<void>;
  abstract findAll(): Promise<CardDefinition[]>;
}
