export type TokenType = 'access' | 'refresh' | 'extension';

export interface JwtPayload {
  sub: string;
  email: string | null;
  type: TokenType;
  iat?: number;
  exp?: number;
}

export interface AuthRequestUser {
  id: string;
  email: string | null;
  tokenType: Exclude<TokenType, 'refresh'>;
}
