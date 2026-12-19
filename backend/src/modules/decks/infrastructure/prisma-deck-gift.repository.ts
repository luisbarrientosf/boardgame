import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../shared/database/prisma.service';
import { DeckGiftRepository } from '../domain/deck';

@Injectable()
export class PrismaDeckGiftRepository extends DeckGiftRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async usersWithout(giftId: string): Promise<string[]> {
    const rows = await this.prisma.user.findMany({ where: { deckGifts: { none: { giftId } } }, select: { id: true } });
    return rows.map((r) => r.id);
  }
  async record(userId: string, giftId: string): Promise<boolean> {
    try {
      await this.prisma.deckGift.create({ data: { userId, giftId } });
      return true;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
      throw err;
    }
  }
}
