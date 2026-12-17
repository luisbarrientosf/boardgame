import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { AuthUser, JwtPayload } from './auth-user';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();
    request.user = verifyToken(this.jwt, token);
    return true;
  }
}

export function verifyToken(jwt: JwtService, token: string): AuthUser {
  try {
    const payload = jwt.verify<JwtPayload>(token);
    return { id: payload.sub, username: payload.username };
  } catch {
    throw new UnauthorizedException();
  }
}
