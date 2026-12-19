import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CatalogService } from '../../catalog/application/catalog.service';
import { GIFT_DECKS, GiftDeck } from '../../catalog/domain/gift-decks';
import { CollectionService } from '../../collection/application/collection.service';
import { USER_REGISTERED, UserRegisteredEvent } from '../../identity/domain/user';
import { DeckGiftRepository, DeckRepository } from '../domain/deck';

/**
 * Gift decks (spec 008): every player gets each ready-made deck once, plus any copies of its cards they are missing.
 * Runs on boot for existing players and on registration for new ones. Deleting a gift deck does not bring it back.
 */
@Injectable()
export class DeckGiftService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DeckGiftService.name);

  constructor(
    private readonly gifts: DeckGiftRepository,
    private readonly decks: DeckRepository,
    private readonly collection: CollectionService,
    private readonly catalog: CatalogService,
  ) {}

  async onApplicationBootstrap() {
    let given = 0;
    for (const gift of GIFT_DECKS)
      for (const userId of await this.gifts.usersWithout(gift.id)) {
        try {
          if (await this.give(userId, gift)) given++;
        } catch (err) {
          this.logger.warn(`Gift deck ${gift.id} for ${userId} failed: ${(err as Error).message}`);
        }
      }
    if (given) this.logger.log(`Gave ${given} gift deck(s)`);
  }

  /** New players: CollectionService already grants the gift decks' cards on registration, so only the decks are created here. */
  @OnEvent(USER_REGISTERED, { promisify: true })
  async onRegistered(event: UserRegisteredEvent) {
    for (const gift of GIFT_DECKS) if (await this.gifts.record(event.userId, gift.id)) await this.decks.create({ userId: event.userId, name: gift.name, cards: gift.cards });
  }

  /** Existing players: missing copies of the cards, then the deck. */
  private async give(userId: string, gift: GiftDeck): Promise<boolean> {
    if (!(await this.gifts.record(userId, gift.id))) return false;
    const owned = await this.collection.ownedQuantities(userId);
    const missing = gift.cards
      .filter((e) => this.catalog.get(e.cardCode).type !== 'land')
      .map((e) => ({ cardCode: e.cardCode, quantity: e.quantity - (owned.get(e.cardCode) ?? 0) }))
      .filter((e) => e.quantity > 0);
    if (missing.length) await this.collection.grant(userId, missing);
    await this.decks.create({ userId, name: gift.name, cards: gift.cards });
    return true;
  }
}
