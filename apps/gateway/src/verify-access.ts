import { loadEnv } from '@dk/config';
import { verifyAccessToken } from '@dk/auth';
import { UnauthorizedError } from '@dk/errors';
import { isBlacklisted, isSessionActive } from './token-service';

const env = loadEnv();

export interface Principal {
  userId: string;
  companyId: string | null;
  roles: string[];
  permissions: string[];
  isPlatformAdmin: boolean;
  sessionId: string;
  tokenVersion: number;
  jti: string;
  exp: number;
}

/** Full verification of a user access token: signature, blacklist, active session. */
export async function verifyRequest(authorization?: string): Promise<Principal> {
  if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedError('Token ausente');
  let claims;
  try {
    claims = await verifyAccessToken(authorization.slice(7), env.JWT_ACCESS_SECRET);
  } catch {
    throw new UnauthorizedError('Token inválido ou expirado');
  }
  if (claims.jti && (await isBlacklisted(claims.jti))) throw new UnauthorizedError('Token revogado');
  if (claims.sessionId && !(await isSessionActive(claims.sessionId))) throw new UnauthorizedError('Sessão encerrada');

  return {
    userId: claims.sub,
    companyId: claims.companyId ?? null,
    roles: claims.roles ?? [],
    permissions: claims.permissions ?? [],
    isPlatformAdmin: claims.isPlatformAdmin ?? false,
    sessionId: claims.sessionId,
    tokenVersion: claims.tokenVersion ?? 0,
    jti: claims.jti as string,
    exp: claims.exp as number,
  };
}
