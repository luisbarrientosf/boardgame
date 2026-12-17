import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotFoundError, RuleViolationError } from '../../../shared/domain/domain-error';
import { CatalogService } from '../../catalog/application/catalog.service';
import { DeckEntry, STARTER_DECKS } from '../../catalog/domain/starter-decks';
import { CollectionService } from '../../collection/application/collection.service';
import { USER_REGISTERED, UserRegisteredEvent } from '../../identity/domain/user';
import { Deck, DeckRepository, DeckValidation, normalizeEntries, validateDeck } from '../domain/deck';

export type DeckView = Deck & DeckValidation;
const MAX_DECKS = 30;

@Injectable()
export class DeckService {
  constructor(
    private readonly decks: DeckRepository,
    private readonly collection: CollectionService,
    private readonly catalog: CatalogService,
  ) {}

  @OnEvent(USER_REGISTERED, { promisify: true })
  async createStarterDecks(event: UserRegisteredEvent) {
    for (const deck of STARTER_DECKS) await this.decks.create({ userId: event.userId, name: deck.name, cards: deck.cards });
  }

  async list(userId: string): Promise<DeckView[]> {
    const [decks, owned] = await Promise.all([this.decks.listByUser(userId), this.collection.ownedQuantities(userId)]);
    return decks.map((d) => this.view(d, owned));
  }

  async get(userId: string, id: string): Promise<DeckView> {
    const deck = await this.owned(userId, id);
    return this.view(deck, await this.collection.ownedQuantities(userId));
  }

  async create(userId: string, name: string, cards: DeckEntry[]): Promise<DeckView> {
    if ((await this.decks.listByUser(userId)).length >= MAX_DECKS) throw new RuleViolationError(`Max ${MAX_DECKS} decks`);
    const deck = await this.decks.create({ userId, name: name.trim(), cards: this.sanitize(cards) });
    return this.view(deck, await this.collection.ownedQuantities(userId));
  }

  async update(userId: string, id: string, name: string, cards: DeckEntry[]): Promise<DeckView> {
    await this.owned(userId, id);
    const deck = await this.decks.update(id, { name: name.trim(), cards: this.sanitize(cards) });
    return this.view(deck, await this.collection.ownedQuantities(userId));
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.owned(userId, id);
    await this.decks.delete(id);
  }

  /** Expanded card codes of a valid deck, used to start a match. */
  async cardsForPlay(userId: string, id: string): Promise<{ name: string; codes: string[] }> {
    const deck = await this.get(userId, id);
    if (!deck.valid) throw new RuleViolationError(`Deck is not valid: ${deck.issues.join('; ')}`);
    return { name: deck.name, codes: deck.cards.flatMap((c) => Array<string>(c.quantity).fill(c.cardCode)) };
  }

  private sanitize(cards: DeckEntry[]): DeckEntry[] {
    const entries = normalizeEntries(cards);
    const unknown = entries.find((e) => !this.catalog.has(e.cardCode));
    if (unknown) throw new RuleViolationError(`Unknown card ${unknown.cardCode}`);
    return entries;
  }

  private async owned(userId: string, id: string): Promise<Deck> {
    const deck = await this.decks.findById(id);
    if (!deck || deck.userId !== userId) throw new NotFoundError('Deck not found');
    return deck;
  }

  private view(deck: Deck, owned: Map<string, number>): DeckView {
    return { ...deck, ...validateDeck(deck.cards, owned, (code) => (this.catalog.has(code) ? this.catalog.get(code) : undefined)) };
  }
}
