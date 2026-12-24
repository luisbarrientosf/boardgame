import { Module } from '@nestjs/common';
import { AuthService } from './application/auth.service';
import { PasswordHasher, PasswordResetRepository, UserRepository } from './domain/ports';
import { BcryptPasswordHasher } from './infrastructure/bcrypt-password-hasher';
import { PrismaPasswordResetRepository, PrismaUserRepository } from './infrastructure/prisma-repositories';
import { AuthController } from './presentation/auth.controller';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: UserRepository, useClass: PrismaUserRepository },
    { provide: PasswordResetRepository, useClass: PrismaPasswordResetRepository },
    { provide: PasswordHasher, useClass: BcryptPasswordHasher },
  ],
  exports: [AuthService],
})
export class IdentityModule {}
