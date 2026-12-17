import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { DeckEntry } from '../../catalog/domain/starter-decks';
import { Deck, DeckRepository } from '../domain/deck';

type DeckRow = Omit<Deck, 'cards'> & { cards: unknown };
const toDomain = (row: DeckRow): Deck => ({ ...row, cards: row.cards as DeckEntry[] });

@Injectable()
export class PrismaDeckRepository extends DeckRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async listByUser(userId: string): Promise<Deck[]> {
    return (await this.prisma.deck.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } })).map(toDomain);
  }
  async findById(id: string): Promise<Deck | null> {
    const row = await this.prisma.deck.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }
  async create(data: Pick<Deck, 'userId' | 'name' | 'cards'>): Promise<Deck> {
    return toDomain(await this.prisma.deck.create({ data: { ...data, cards: data.cards as object[] } }));
  }
  async update(id: string, data: Pick<Deck, 'name' | 'cards'>): Promise<Deck> {
    return toDomain(await this.prisma.deck.update({ where: { id }, data: { ...data, cards: data.cards as object[] } }));
  }
  async delete(id: string): Promise<void> {
    await this.prisma.deck.delete({ where: { id } });
  }
}
