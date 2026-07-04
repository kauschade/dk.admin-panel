import { SignJWT, jwtVerify, type JWTPayload } from 'jose';

/**
 * JWT helpers (HS256 now; swap to RS256 with a key pair in production for rotation).
 * Two token audiences: user access tokens and internal service tokens.
 */

export interface AccessTokenClaims extends JWTPayload {
  sub: string; // userId
  companyId: string | null;
  roles: string[];
  permissions: string[];
  sessionId: string;
  isPlatformAdmin: boolean;
  tokenVersion: number;
}

export interface ServiceTokenClaims extends JWTPayload {
  sub: string; // userId on whose behalf the gateway calls
  companyId: string | null;
  roles: string[];
  permissions: string[];
  isPlatformAdmin: boolean;
  traceId: string;
}

function key(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signAccessToken(
  claims: Omit<AccessTokenClaims, keyof JWTPayload> & { jti: string },
  secret: string,
  ttlSeconds: number,
): Promise<string> {
  return new SignJWT(claims as unknown as JWTPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setJti(claims.jti)
    .setIssuer('dk-gateway')
    .setAudience('dk-user')
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key(secret));
}

export async function verifyAccessToken(token: string, secret: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, key(secret), {
    issuer: 'dk-gateway',
    audience: 'dk-user',
  });
  return payload as AccessTokenClaims;
}

export async function signServiceToken(
  claims: Omit<ServiceTokenClaims, keyof JWTPayload>,
  secret: string,
  ttlSeconds = 60,
): Promise<string> {
  return new SignJWT(claims as unknown as JWTPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('dk-gateway')
    .setAudience('dk-internal')
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key(secret));
}

export async function verifyServiceToken(token: string, secret: string): Promise<ServiceTokenClaims> {
  const { payload } = await jwtVerify(token, key(secret), {
    issuer: 'dk-gateway',
    audience: 'dk-internal',
  });
  return payload as ServiceTokenClaims;
}
