import { and, eq } from 'drizzle-orm';
import { loadEnv } from '@dk/config';
import { signAccessToken, uuidv7, randomToken, sha256 } from '@dk/auth';
import { db, schema } from './db/client';
import type { PlatformUser } from './platform-client';

const env = loadEnv();

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

interface Principal {
  id: string;
  companyId: string | null;
  isPlatformAdmin: boolean;
  roles: string[];
  permissions: string[];
  tokenVersion: number;
}

async function issueAccess(p: Principal, sessionId: string): Promise<string> {
  return signAccessToken(
    {
      jti: uuidv7(),
      sub: p.id,
      companyId: p.companyId,
      roles: p.roles,
      permissions: p.permissions,
      sessionId,
      isPlatformAdmin: p.isPlatformAdmin,
      tokenVersion: p.tokenVersion,
    },
    env.JWT_ACCESS_SECRET,
    env.ACCESS_TOKEN_TTL,
  );
}

async function issueRefresh(sessionId: string, familyId: string): Promise<string> {
  const token = randomToken(32);
  await db.insert(schema.refreshTokens).values({
    id: uuidv7(),
    sessionId,
    tokenHash: await sha256(token),
    familyId,
    expiresAt: Date.now() + env.REFRESH_TOKEN_TTL * 1000,
  });
  return token;
}

/** Create a new session for a freshly authenticated user. */
export async function createSession(user: PlatformUser, meta: { ip?: string; userAgent?: string }): Promise<IssuedTokens> {
  const sessionId = uuidv7();
  const familyId = uuidv7();
  await db.insert(schema.sessions).values({
    id: sessionId,
    userId: user.id,
    companyId: user.companyId,
    ip: meta.ip,
    userAgent: meta.userAgent,
    deviceLabel: meta.userAgent?.slice(0, 80),
    expiresAt: Date.now() + env.REFRESH_TOKEN_TTL * 1000,
  });
  const accessToken = await issueAccess(user, sessionId);
  const refreshToken = await issueRefresh(sessionId, familyId);
  return { accessToken, refreshToken, sessionId };
}

/** Rotate a refresh token; detects reuse and revokes the whole family on compromise. */
export async function rotateRefresh(rawToken: string, principal: Principal): Promise<IssuedTokens> {
  const tokenHash = await sha256(rawToken);
  const [current] = await db.select().from(schema.refreshTokens).where(eq(schema.refreshTokens.tokenHash, tokenHash));
  if (!current || current.revokedAt || current.expiresAt < Date.now()) throw new Error('invalid_refresh');

  // Reuse detection: an already-used token being presented again => compromise.
  if (current.usedAt) {
    await db.update(schema.refreshTokens).set({ revokedAt: Date.now() }).where(eq(schema.refreshTokens.familyId, current.familyId));
    throw new Error('refresh_reuse');
  }

  await db.update(schema.refreshTokens).set({ usedAt: Date.now(), revokedAt: Date.now() }).where(eq(schema.refreshTokens.id, current.id));
  await db.update(schema.sessions).set({ lastUsedAt: Date.now() }).where(eq(schema.sessions.id, current.sessionId));

  const accessToken = await issueAccess(principal, current.sessionId);
  const refreshToken = await issueRefresh(current.sessionId, current.familyId);
  return { accessToken, refreshToken, sessionId: current.sessionId };
}

export async function sessionIdForRefresh(rawToken: string): Promise<string | null> {
  const tokenHash = await sha256(rawToken);
  const [row] = await db.select().from(schema.refreshTokens).where(eq(schema.refreshTokens.tokenHash, tokenHash));
  return row?.sessionId ?? null;
}

export async function revokeSession(sessionId: string) {
  await db.update(schema.sessions).set({ revokedAt: Date.now() }).where(eq(schema.sessions.id, sessionId));
  await db.update(schema.refreshTokens).set({ revokedAt: Date.now() }).where(eq(schema.refreshTokens.sessionId, sessionId));
}

export async function revokeAllSessions(userId: string) {
  const rows = await db.select().from(schema.sessions).where(eq(schema.sessions.userId, userId));
  for (const s of rows) await revokeSession(s.id);
}

export async function isSessionActive(sessionId: string): Promise<boolean> {
  const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId));
  return !!s && !s.revokedAt && s.expiresAt > Date.now();
}

export async function blacklistAccess(jti: string, userId: string, exp: number) {
  await db.insert(schema.revokedTokens).values({ jti, userId, reason: 'logout', expiresAt: exp * 1000 }).onConflictDoNothing();
}

export async function isBlacklisted(jti: string): Promise<boolean> {
  const [row] = await db.select().from(schema.revokedTokens).where(eq(schema.revokedTokens.jti, jti));
  return !!row;
}

export async function listSessions(userId: string) {
  return db.select().from(schema.sessions).where(and(eq(schema.sessions.userId, userId)));
}
