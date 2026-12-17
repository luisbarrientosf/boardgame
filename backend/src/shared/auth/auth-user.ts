export interface AuthUser {
  id: string;
  username: string;
}

export interface JwtPayload {
  sub: string;
  username: string;
}
