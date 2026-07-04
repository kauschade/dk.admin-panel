import { Elysia } from 'elysia';
import { verifyServiceToken } from '@dk/auth';
import { AppError, toErrorResponse, UnauthorizedError } from '@dk/errors';
import type { AuthContext } from './context';

/** Maps thrown AppErrors (and unknown errors) to the standard error envelope. */
export const errorHandler = new Elysia({ name: 'error-handler' }).onError(({ error, set, code }) => {
  if (error instanceof AppError) {
    const { status, body } = toErrorResponse(error);
    set.status = status;
    return body;
  }
  if (code === 'VALIDATION') {
    set.status = 422;
    return { error: { code: 'VALIDATION_ERROR', message: 'Validation failed', details: String((error as Error).message) } };
  }
  if (code === 'NOT_FOUND') {
    set.status = 404;
    return { error: { code: 'NOT_FOUND', message: 'Route not found' } };
  }
  const { status, body } = toErrorResponse(error);
  set.status = status;
  // eslint-disable-next-line no-console
  console.error('[unhandled]', error);
  return body;
});

/**
 * Verifies the internal service token issued by the gateway and derives AuthContext.
 * Internal services trust ONLY the gateway; direct external calls are rejected.
 */
export function internalAuth(serviceSecret: string) {
  return new Elysia({ name: 'internal-auth' })
    .derive({ as: 'global' }, async ({ headers }): Promise<{ auth: AuthContext | null }> => {
      const authz = headers['authorization'];
      if (!authz?.startsWith('Bearer ')) return { auth: null };
      try {
        const claims = await verifyServiceToken(authz.slice(7), serviceSecret);
        return {
          auth: {
            userId: claims.sub,
            companyId: claims.companyId ?? null,
            roles: claims.roles ?? [],
            permissions: claims.permissions ?? [],
            isPlatformAdmin: claims.isPlatformAdmin ?? false,
            traceId: claims.traceId ?? headers['x-request-id'] ?? 'no-trace',
          },
        };
      } catch {
        return { auth: null };
      }
    });
}

/** Guard that requires a valid auth context (any authenticated caller). */
export const requireAuth = new Elysia({ name: 'require-auth' }).onBeforeHandle(
  ({ auth }: { auth: AuthContext | null }) => {
    if (!auth) throw new UnauthorizedError();
  },
);
