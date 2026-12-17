import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { Pack, PackRepository } from '../domain/pack';

@Injectable()
export class PrismaPackRepository extends PackRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async create(userId: string, packType: string): Promise<Pack> {
    return this.toDomain(await this.prisma.pack.create({ data: { userId, packType } }));
  }
  async listUnopened(userId: string): Promise<Pack[]> {
    const rows = await this.prisma.pack.findMany({ where: { userId, openedAt: null }, orderBy: { purchasedAt: 'asc' } });
    return rows.map((r) => this.toDomain(r));
  }
  async markOpened(userId: string, packId: string, contents: string[]): Promise<boolean> {
    const { count } = await this.prisma.pack.updateMany({
      where: { id: packId, userId, openedAt: null },
      data: { openedAt: new Date(), contents },
    });
    return count === 1;
  }
  private toDomain(row: { id: string; userId: string; packType: string; purchasedAt: Date; openedAt: Date | null; contents: unknown }): Pack {
    return { ...row, contents: (row.contents as string[] | null) ?? null };
  }
}
