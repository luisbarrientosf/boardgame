import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../../../shared/auth/auth-user';
import { AuthService } from '../../identity/application/auth.service';

/** Runs after JwtAuthGuard. Looks the account up every time, so removing an admin works at once. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    if (!user || !(await this.auth.isAdmin(user.id))) throw new ForbiddenException('Administrators only');
    return true;
  }
}
