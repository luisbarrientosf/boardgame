import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CatalogService } from '../../catalog/application/catalog.service';
import { GIFT_DECKS } from '../../catalog/domain/gift-decks';
import { STARTER_DECKS } from '../../catalog/domain/starter-decks';
import { USER_REGISTERED, UserRegisteredEvent } from '../../identity/domain/user';
import { CardOwnershipRepository, OwnedCard, STARTING_COINS, WalletRepository } from '../domain/ports';

@Injectable()
export class CollectionService {
  constructor(
    private readonly wallets: WalletRepository,
    private readonly ownership: CardOwnershipRepository,
    private readonly catalog: CatalogService,
  ) {}

  @OnEvent(USER_REGISTERED, { promisify: true })
  async provisionNewPlayer(event: UserRegisteredEvent) {
    await this.wallets.create(event.userId, STARTING_COINS);
    // Enough copies for every starter and gift deck (spec 008): the most any single deck needs of each card
    const totals = new Map<string, number>();
    for (const deck of [...STARTER_DECKS, ...GIFT_DECKS]) {
      for (const entry of deck.cards) {
        if (this.catalog.get(entry.cardCode).type === 'land') continue; // basic lands are unlimited
        totals.set(entry.cardCode, Math.max(totals.get(entry.cardCode) ?? 0, entry.quantity));
      }
    }
    await this.ownership.grant(event.userId, [...totals].map(([cardCode, quantity]) => ({ cardCode, quantity })));
  }

  /** Owned cards plus basic lands (always available, unlimited). */
  async collection(userId: string): Promise<OwnedCard[]> {
    const owned = await this.ownership.list(userId);
    return owned.filter((card) => this.catalog.has(card.cardCode));
  }

  async ownedQuantities(userId: string): Promise<Map<string, number>> {
    return new Map((await this.ownership.list(userId)).map((c) => [c.cardCode, c.quantity]));
  }

  grant(userId: string, cards: OwnedCard[]) {
    return this.ownership.grant(userId, cards);
  }

  balance(userId: string) {
    return this.wallets.balance(userId);
  }

  credit(userId: string, amount: number) {
    return this.wallets.credit(userId, amount);
  }

  tryDebit(userId: string, amount: number) {
    return this.wallets.tryDebit(userId, amount);
  }
}
