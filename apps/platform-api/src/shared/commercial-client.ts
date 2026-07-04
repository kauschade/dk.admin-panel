import { loadEnv } from '@dk/config';
import { signServiceToken } from '@dk/auth';
import { ServiceUnavailableError } from '@dk/errors';
import type { AuthContext } from '@dk/service-kit';

const env = loadEnv();

/** Mint a short-lived internal token so platform can call commercial as the current actor. */
async function serviceToken(ctx: AuthContext): Promise<string> {
  return signServiceToken(
    {
      sub: ctx.userId,
      companyId: ctx.companyId,
      roles: ctx.roles,
      permissions: ctx.permissions,
      isPlatformAdmin: ctx.isPlatformAdmin,
      traceId: ctx.traceId,
    },
    env.SERVICE_JWT_SECRET,
    30,
  );
}

async function call<T>(ctx: AuthContext, path: string, init?: RequestInit): Promise<T> {
  const token = await serviceToken(ctx);
  try {
    const res = await fetch(`${env.COMMERCIAL_API_URL}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        'x-request-id': ctx.traceId,
        ...(init?.headers ?? {}),
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ServiceUnavailableError('Commercial API error', body);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ServiceUnavailableError) throw err;
    // Circuit-breaker-lite: on network failure, deny sensitive ops.
    throw new ServiceUnavailableError('Commercial API unavailable');
  }
}

export interface Eligibility {
  companyId: string;
  active: boolean;
  isActive: boolean;
  licenseValid: boolean;
  seats: number;
  plan: { id: string; name: string; slug: string; maxUsers: number; maxProducts: number } | null;
  features: Record<string, boolean>;
}

export const commercial = {
  validateCnpj: (ctx: AuthContext, cnpj: string) =>
    call<{ cnpj: string; valid: boolean; status: string }>(ctx, '/cnpj/validate', {
      method: 'POST',
      body: JSON.stringify({ cnpj }),
    }),
  eligibility: (ctx: AuthContext, companyId: string) => call<Eligibility>(ctx, `/companies/${companyId}/eligibility`),
  listPlans: (ctx: AuthContext) => call<Array<{ id: string; name: string; slug: string; maxUsers: number }>>(ctx, '/plans'),
  upsertLicense: (ctx: AuthContext, companyId: string, body: unknown) =>
    call(ctx, `/companies/${companyId}/license`, { method: 'POST', body: JSON.stringify(body) }),
  setStatus: (ctx: AuthContext, companyId: string, isActive: boolean, reason?: string) =>
    call(ctx, `/companies/${companyId}/status`, { method: 'POST', body: JSON.stringify({ isActive, reason }) }),
};
