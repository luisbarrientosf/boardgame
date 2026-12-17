import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { CardOwnershipRepository, OwnedCard, WalletRepository } from '../domain/ports';

@Injectable()
export class PrismaWalletRepository extends WalletRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async create(userId: string, coins: number) {
    await this.prisma.wallet.create({ data: { userId, coins } });
  }
  async balance(userId: string) {
    return (await this.prisma.wallet.findUnique({ where: { userId } }))?.coins ?? 0;
  }
  async credit(userId: string, amount: number) {
    await this.prisma.wallet.update({ where: { userId }, data: { coins: { increment: amount } } });
  }
  async tryDebit(userId: string, amount: number) {
    // Conditional update = atomic; concurrent purchases can never overdraw.
    const { count } = await this.prisma.wallet.updateMany({
      where: { userId, coins: { gte: amount } },
      data: { coins: { decrement: amount } },
    });
    return count === 1;
  }
}

@Injectable()
export class PrismaCardOwnershipRepository extends CardOwnershipRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  list(userId: string): Promise<OwnedCard[]> {
    return this.prisma.userCard.findMany({
      where: { userId, quantity: { gt: 0 } },
      select: { cardCode: true, quantity: true },
      orderBy: { cardCode: 'asc' },
    });
  }
  /** Adds quantities. Duplicated codes in one call are merged first. */
  async grant(userId: string, cards: OwnedCard[]) {
    const merged = new Map<string, number>();
    for (const c of cards) merged.set(c.cardCode, (merged.get(c.cardCode) ?? 0) + c.quantity);
    await this.prisma.$transaction(
      [...merged].map(([cardCode, quantity]) =>
        this.prisma.userCard.upsert({
          where: { userId_cardCode: { userId, cardCode } },
          create: { userId, cardCode, quantity },
          update: { quantity: { increment: quantity } },
        }),
      ),
    );
  }
}
