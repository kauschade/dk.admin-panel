import { loadEnv } from '@dk/config';
import { signServiceToken } from '@dk/auth';
import { UnauthorizedError, AppError } from '@dk/errors';

const env = loadEnv();

/** System-level service token so the gateway can reach platform internal endpoints (login lookups). */
async function systemToken(traceId: string): Promise<string> {
  return signServiceToken(
    { sub: 'gateway-system', companyId: null, roles: [], permissions: [], isPlatformAdmin: false, traceId },
    env.SERVICE_JWT_SECRET,
    30,
  );
}

async function call<T>(path: string, traceId: string, init?: RequestInit): Promise<T> {
  const token = await systemToken(traceId);
  const res = await fetch(`${env.PLATFORM_API_URL}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'x-request-id': traceId, ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(5000),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { message: string } };
  if (!res.ok) throw new AppError('UPSTREAM', json.error?.message ?? 'Upstream error', res.status);
  return json.data as T;
}

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  companyId: string | null;
  isPlatformAdmin: boolean;
  status: string;
  passwordHash: string | null;
  tokenVersion: number;
  mfaEnabled: boolean;
  roles: string[];
  permissions: string[];
  company: { id: string; tradeName: string; status: string } | null;
}

export const platform = {
  userByEmail: (email: string, traceId: string) =>
    call<PlatformUser>('/internal/users/by-email', traceId, { method: 'POST', body: JSON.stringify({ email }) }).catch(() => {
      throw new UnauthorizedError('Credenciais inválidas');
    }),
  userSecurity: (id: string, traceId: string) =>
    call<{ id: string; companyId: string | null; isPlatformAdmin: boolean; status: string; tokenVersion: number; roles: string[]; permissions: string[] }>(
      `/internal/users/${id}/security`,
      traceId,
    ),
  touchLogin: (id: string, traceId: string) => call(`/internal/users/${id}/touch-login`, traceId, { method: 'POST' }).catch(() => null),
  acceptInvite: (body: unknown, traceId: string) => call('/internal/invites/accept', traceId, { method: 'POST', body: JSON.stringify(body) }),
  resetPassword: (body: unknown, traceId: string) => call('/internal/password/reset', traceId, { method: 'POST', body: JSON.stringify(body) }),
};
