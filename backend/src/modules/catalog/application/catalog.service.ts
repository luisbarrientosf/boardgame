import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { NotFoundError } from '../../../shared/domain/domain-error';
import { CardDefinition } from '../domain/card';
import { CardCatalogRepository } from '../domain/card-catalog.repository';
import { GENESIS_SET } from '../domain/card-set.seed';
import { SAKURA_SET } from '../domain/sakura-set.seed';

/** Read-mostly catalog: seeded into MongoDB on boot, then served from memory. */
@Injectable()
export class CatalogService implements OnModuleInit {
  private readonly logger = new Logger(CatalogService.name);
  private cards = new Map<string, CardDefinition>();

  constructor(private readonly repository: CardCatalogRepository) {}

  async onModuleInit() {
    await this.repository.upsertMany([...GENESIS_SET, ...SAKURA_SET]);
    const all = await this.repository.findAll();
    this.cards = new Map(all.map((card) => [card.code, card]));
    this.logger.log(`Card catalog loaded (${this.cards.size} cards)`);
  }

  all(): CardDefinition[] {
    return [...this.cards.values()];
  }

  get(code: string): CardDefinition {
    const card = this.cards.get(code);
    if (!card) throw new NotFoundError(`Card ${code} not found`);
    return card;
  }

  has(code: string): boolean {
    return this.cards.has(code);
  }
}
