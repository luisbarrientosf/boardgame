import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { PasswordResetRepository, PasswordResetToken, UserRepository } from '../domain/ports';
import { User } from '../domain/user';

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }
  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }
  findByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { username: { equals: username, mode: 'insensitive' } } });
  }
  create(data: Pick<User, 'email' | 'username' | 'passwordHash'>): Promise<User> {
    return this.prisma.user.create({ data });
  }
  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  }
}

@Injectable()
export class PrismaPasswordResetRepository extends PasswordResetRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  async create(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.prisma.passwordResetToken.create({ data: { userId, tokenHash, expiresAt } });
  }
  findValidByHash(tokenHash: string): Promise<PasswordResetToken | null> {
    return this.prisma.passwordResetToken.findFirst({ where: { tokenHash, usedAt: null } });
  }
  async markUsed(id: string): Promise<boolean> {
    const { count } = await this.prisma.passwordResetToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
    return count === 1;
  }
  async invalidateAllForUser(userId: string): Promise<void> {
    await this.prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
  }
}
