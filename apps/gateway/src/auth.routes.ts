import { Elysia } from 'elysia';
import { loadEnv } from '@dk/config';
import { verifyPassword, uuidv7 } from '@dk/auth';
import { loginSchema, forgotPasswordSchema, resetPasswordSchema, acceptInviteSchema } from '@dk/contracts';
import { UnauthorizedError, ForbiddenError } from '@dk/errors';
import { parse } from './parse';
import { rateLimit } from './rate-limit';
import { platform } from './platform-client';
import {
  createSession,
  rotateRefresh,
  revokeSession,
  revokeAllSessions,
  blacklistAccess,
  sessionIdForRefresh,
  listSessions,
} from './token-service';
import { verifyRequest } from './verify-access';

const env = loadEnv();
const isProd = env.NODE_ENV === 'production';

const REFRESH_COOKIE = 'dk_refresh';
function cookieHeader(token: string, maxAgeSec: number): string {
  const parts = [
    `${REFRESH_COOKIE}=${token}`,
    'HttpOnly',
    'Path=/api/v1/auth',
    `Max-Age=${maxAgeSec}`,
    'SameSite=Strict',
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}
function clearCookie(): string {
  return `${REFRESH_COOKIE}=; HttpOnly; Path=/api/v1/auth; Max-Age=0; SameSite=Strict`;
}
function readRefresh(cookie?: string): string | null {
  if (!cookie) return null;
  const m = cookie.match(new RegExp(`${REFRESH_COOKIE}=([^;]+)`));
  return m ? m[1] : null;
}

export const authRoutes = new Elysia({ prefix: '/api/v1/auth' })
  .post('/login', async ({ body, headers, set, server, request }) => {
    const ip = server?.requestIP(request)?.address ?? headers['x-forwarded-for'] ?? 'unknown';
    const input = parse(loginSchema, body);
    const traceId = uuidv7();

    await rateLimit(`login:${ip}`, 10, 60_000);
    await rateLimit(`login:${input.email}`, 5, 60_000);

    const user = await platform.userByEmail(input.email, traceId);
    if (!user.passwordHash || user.status !== 'active') throw new UnauthorizedError('Credenciais inválidas');
    const ok = await verifyPassword(input.password, user.passwordHash);
    if (!ok) throw new UnauthorizedError('Credenciais inválidas');

    // Company must not be suspended/blocked
    if (user.company && user.company.status !== 'active') throw new ForbiddenError('Empresa inativa. Contate o suporte.');

    const { accessToken, refreshToken } = await createSession(user, { ip: String(ip), userAgent: headers['user-agent'] });
    await platform.touchLogin(user.id, traceId);

    set.headers['set-cookie'] = cookieHeader(refreshToken, env.REFRESH_TOKEN_TTL);
    return {
      data: {
        accessToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          companyId: user.companyId,
          isPlatformAdmin: user.isPlatformAdmin,
          roles: user.roles,
          permissions: user.permissions,
        },
        company: user.company,
      },
    };
  })

  .post('/refresh', async ({ headers, set }) => {
    const raw = readRefresh(headers['cookie']);
    if (!raw) throw new UnauthorizedError('Refresh ausente');
    const traceId = uuidv7();

    const sessionId = await sessionIdForRefresh(raw);
    if (!sessionId) throw new UnauthorizedError('Refresh inválido');

    // Fetch the session to resolve its user, then pull fresh security fields.
    const { db, schema } = await import('./db/client');
    const { eq } = await import('drizzle-orm');
    const [session] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, sessionId));
    if (!session || session.revokedAt) throw new UnauthorizedError('Sessão encerrada');

    const security = await platform.userSecurity(session.userId, traceId);
    if (security.status !== 'active') throw new UnauthorizedError('Usuário inativo');

    try {
      const { accessToken, refreshToken } = await rotateRefresh(raw, {
        id: security.id,
        companyId: security.companyId,
        isPlatformAdmin: security.isPlatformAdmin,
        roles: security.roles,
        permissions: security.permissions,
        tokenVersion: security.tokenVersion,
      });
      set.headers['set-cookie'] = cookieHeader(refreshToken, env.REFRESH_TOKEN_TTL);
      return { data: { accessToken } };
    } catch (e) {
      set.headers['set-cookie'] = clearCookie();
      throw new UnauthorizedError('Sessão inválida. Faça login novamente.');
    }
  })

  .post('/logout', async ({ headers, set }) => {
    const raw = readRefresh(headers['cookie']);
    if (raw) {
      const sessionId = await sessionIdForRefresh(raw);
      if (sessionId) await revokeSession(sessionId);
    }
    // Blacklist current access token if present
    try {
      const p = await verifyRequest(headers['authorization']);
      await blacklistAccess(p.jti, p.userId, p.exp);
    } catch {
      /* no valid access token, ignore */
    }
    set.headers['set-cookie'] = clearCookie();
    return { data: { ok: true } };
  })

  .post('/logout-all', async ({ headers, set }) => {
    const p = await verifyRequest(headers['authorization']);
    await revokeAllSessions(p.userId);
    set.headers['set-cookie'] = clearCookie();
    return { data: { ok: true } };
  })

  .get('/me', async ({ headers }) => {
    const p = await verifyRequest(headers['authorization']);
    const security = await platform.userSecurity(p.userId, uuidv7());
    return {
      data: {
        id: p.userId,
        companyId: security.companyId,
        isPlatformAdmin: security.isPlatformAdmin,
        roles: security.roles,
        permissions: security.permissions,
      },
    };
  })

  .get('/sessions', async ({ headers }) => {
    const p = await verifyRequest(headers['authorization']);
    const rows = await listSessions(p.userId);
    return { data: rows.map((s) => ({ id: s.id, ip: s.ip, device: s.deviceLabel, lastUsedAt: s.lastUsedAt, current: s.id === p.sessionId, revoked: !!s.revokedAt })) };
  })

  .delete('/sessions/:id', async ({ headers, params }) => {
    const p = await verifyRequest(headers['authorization']);
    const rows = await listSessions(p.userId);
    if (!rows.find((s) => s.id === params.id)) throw new UnauthorizedError('Sessão não encontrada');
    await revokeSession(params.id);
    return { data: { id: params.id, revoked: true } };
  })

  .post('/forgot-password', async ({ body }) => {
    parse(forgotPasswordSchema, body);
    // Always respond success (no user enumeration). Reset token creation handled via admin/reset flow.
    return { data: { ok: true } };
  })

  .post('/reset-password', async ({ body }) => {
    const input = parse(resetPasswordSchema, body);
    await platform.resetPassword({ token: input.token, password: input.password }, uuidv7());
    return { data: { ok: true } };
  })

  .post('/accept-invite', async ({ body }) => {
    const input = parse(acceptInviteSchema, body);
    await platform.acceptInvite({ token: input.token, name: input.name, password: input.password }, uuidv7());
    return { data: { ok: true } };
  });
