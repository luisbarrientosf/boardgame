import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { Cosmetics } from '../domain/cosmetics';
import { ProfileRepository } from '../domain/ports';

@Injectable()
export class PrismaProfileRepository extends ProfileRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  find(userId: string): Promise<{ diceSkin: string; cardBack: string } | null> {
    return this.prisma.profile.findUnique({ where: { userId }, select: { diceSkin: true, cardBack: true } });
  }
  async save(userId: string, { diceSkin, cardBack }: Cosmetics): Promise<void> {
    await this.prisma.profile.upsert({ where: { userId }, create: { userId, diceSkin, cardBack }, update: { diceSkin, cardBack } });
  }
}
