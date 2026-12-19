import { Injectable } from '@nestjs/common';
import { NotFoundError, RuleViolationError } from '../../../shared/domain/domain-error';
import { CatalogService } from '../../catalog/application/catalog.service';
import { CardDefinition } from '../../catalog/domain/card';
import { CollectionService } from '../../collection/application/collection.service';
import { generatePack, Pack, PACK_TYPES, PackRepository, PackType } from '../domain/pack';

@Injectable()
export class StoreService {
  constructor(
    private readonly packs: PackRepository,
    private readonly collection: CollectionService,
    private readonly catalog: CatalogService,
  ) {}

  packTypes(): PackType[] {
    return PACK_TYPES;
  }

  async buy(userId: string, packTypeId: string, quantity: number): Promise<{ packs: Pack[]; coins: number }> {
    const type = this.findType(packTypeId);
    if (!(await this.collection.tryDebit(userId, type.price * quantity))) throw new RuleViolationError('Not enough coins');
    const packs: Pack[] = [];
    for (let i = 0; i < quantity; i++) packs.push(await this.packs.create(userId, type.id));
    return { packs, coins: await this.collection.balance(userId) };
  }

  inventory(userId: string): Promise<Pack[]> {
    return this.packs.listUnopened(userId);
  }

  /** Opens a pack. `newCards[i]` is true for the first copy of a card the player did not own before. */
  async open(userId: string, packId: string): Promise<{ cards: CardDefinition[]; newCards: boolean[] }> {
    const unopened = await this.packs.listUnopened(userId);
    const pack = unopened.find((p) => p.id === packId);
    if (!pack) throw new NotFoundError('Pack not found or already opened');
    const cards = generatePack(this.findType(pack.packType), this.catalog.all());
    const codes = cards.map((c) => c.code);
    if (!(await this.packs.markOpened(userId, packId, codes))) throw new NotFoundError('Pack not found or already opened');
    const owned = await this.collection.ownedQuantities(userId);
    const seen = new Set<string>();
    const newCards = codes.map((code) => {
      const isNew = !owned.get(code) && !seen.has(code);
      seen.add(code);
      return isNew;
    });
    await this.collection.grant(userId, codes.map((cardCode) => ({ cardCode, quantity: 1 })));
    return { cards, newCards };
  }

  private findType(id: string): PackType {
    const type = PACK_TYPES.find((t) => t.id === id);
    if (!type) throw new NotFoundError(`Pack type ${id} not found`);
    return type;
  }
}
