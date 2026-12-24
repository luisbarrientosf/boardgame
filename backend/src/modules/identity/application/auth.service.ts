import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import { JwtPayload } from '../../../shared/auth/auth-user';
import { ConflictError, NotFoundError, RuleViolationError, UnauthorizedError } from '../../../shared/domain/domain-error';
import { Mailer } from '../../../shared/mail/mailer';
import { PasswordHasher, PasswordResetRepository, UserRepository } from '../domain/ports';
import { User, USER_REGISTERED, UserRegisteredEvent } from '../domain/user';

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export interface AuthResult {
  accessToken: string;
  user: PublicUser;
}
export interface PublicUser {
  id: string;
  email: string;
  username: string;
  /** Shows the admin panel; the server checks it again on every admin request (spec 010) */
  isAdmin: boolean;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UserRepository,
    private readonly resets: PasswordResetRepository,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly mailer: Mailer,
    private readonly config: ConfigService,
    private readonly events: EventEmitter2,
  ) {}

  async register(email: string, username: string, password: string): Promise<AuthResult> {
    email = email.trim().toLowerCase();
    username = username.trim();
    if (await this.users.findByEmail(email)) throw new ConflictError('Email already registered');
    if (await this.users.findByUsername(username)) throw new ConflictError('Username already taken');
    const user = await this.users.create({ email, username, passwordHash: await this.hasher.hash(password) });
    // Starter wallet, collection and decks are provisioned by listeners (collection & decks modules).
    await this.events.emitAsync(USER_REGISTERED, { userId: user.id, username: user.username } satisfies UserRegisteredEvent);
    return this.issue(user);
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    // Same error for unknown email and wrong password to avoid account enumeration.
    if (!user || !(await this.hasher.verify(password, user.passwordHash))) throw new UnauthorizedError();
    return this.issue(user);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundError('User not found');
    return this.toPublic(user);
  }

  /** Always resolves, whether or not the email exists (no enumeration). */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user) return;
    const token = randomBytes(32).toString('base64url');
    await this.resets.invalidateAllForUser(user.id);
    await this.resets.create(user.id, sha256(token), new Date(Date.now() + RESET_TOKEN_TTL_MS));
    const link = `${this.config.get('FRONTEND_URL', 'http://localhost:5173')}/reset-password?token=${token}`;
    await this.mailer.send(
      user.email,
      'Reset your Arcane Clash password',
      `<p>Hi ${escapeHtml(user.username)},</p><p>Reset your password with this link (valid for 30 minutes):</p><p><a href="${link}">${link}</a></p><p>If you did not request this, ignore this email.</p>`,
    );
    if (this.config.get('NODE_ENV') !== 'production') this.logger.debug(`Password reset requested for ${user.email}`);
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const record = await this.resets.findValidByHash(sha256(token));
    if (!record || record.expiresAt.getTime() < Date.now()) throw new RuleViolationError('Reset link is invalid or expired');
    if (!(await this.resets.markUsed(record.id))) throw new RuleViolationError('Reset link is invalid or expired');
    await this.users.updatePassword(record.userId, await this.hasher.hash(newPassword));
  }

  /** Administrators are the accounts whose email is in ADMIN_EMAILS (comma separated). Nobody by default. */
  async isAdmin(userId: string): Promise<boolean> {
    const user = await this.users.findById(userId);
    return !!user && this.hasAdminEmail(user);
  }

  private hasAdminEmail(user: User): boolean {
    const admins = this.config.get<string>('ADMIN_EMAILS', '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    return admins.includes(user.email.trim().toLowerCase());
  }

  private issue(user: User): AuthResult {
    const payload: JwtPayload = { sub: user.id, username: user.username };
    return { accessToken: this.jwt.sign(payload), user: this.toPublic(user) };
  }

  private toPublic(user: User): PublicUser {
    return { id: user.id, email: user.email, username: user.username, isAdmin: this.hasAdminEmail(user) };
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
