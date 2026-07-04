import { ForbiddenError, UnauthorizedError } from '@dk/errors';
import { hasPermission } from '@dk/auth';

/** Request-scoped tenant/auth context resolved from the internal service token. */
export interface AuthContext {
  userId: string;
  companyId: string | null;
  roles: string[];
  permissions: string[];
  isPlatformAdmin: boolean;
  traceId: string;
}

/** Throws unless there is an authenticated caller. Returns the context. */
export function assertAuth(ctx: AuthContext | null): AuthContext {
  if (!ctx) throw new UnauthorizedError();
  return ctx;
}

/** Throws unless the caller has the required permission. */
export function authorize(ctx: AuthContext | null, permission: string): AuthContext {
  if (!ctx) throw new UnauthorizedError();
  if (!hasPermission(ctx.permissions, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
  return ctx;
}

/** Resolves the tenant scope. Platform admins may pass ?companyId or header to target a tenant. */
export function requireCompany(ctx: AuthContext | null): string {
  if (!ctx) throw new UnauthorizedError();
  if (!ctx.companyId) throw new ForbiddenError('No company scope in context');
  return ctx.companyId;
}
