import { User } from './user';

export abstract class UserRepository {
  abstract findById(id: string): Promise<User | null>;
  abstract findByEmail(email: string): Promise<User | null>;
  abstract findByUsername(username: string): Promise<User | null>;
  abstract create(data: Pick<User, 'email' | 'username' | 'passwordHash'>): Promise<User>;
  abstract updatePassword(userId: string, passwordHash: string): Promise<void>;
}

export interface PasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
}

export abstract class PasswordResetRepository {
  abstract create(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  abstract findValidByHash(tokenHash: string): Promise<PasswordResetToken | null>;
  /** Atomically marks a token as used. Returns false if it was already used. */
  abstract markUsed(id: string): Promise<boolean>;
  abstract invalidateAllForUser(userId: string): Promise<void>;
}

export abstract class PasswordHasher {
  abstract hash(plain: string): Promise<string>;
  abstract verify(plain: string, hash: string): Promise<boolean>;
}
