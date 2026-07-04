import { ForbiddenError } from '@dk/errors';
import type { AuthContext } from '@dk/service-kit';

/**
 * Resolves the company scope for a request.
 * Company users are bound to their token's companyId.
 * Platform admins may target a tenant via the X-Company-Id header (impersonation).
 */
export function companyScope(auth: AuthContext, headerCompanyId?: string): string {
  if (auth.companyId) return auth.companyId;
  if (auth.isPlatformAdmin && headerCompanyId) return headerCompanyId;
  throw new ForbiddenError('No company scope resolved for this request');
}
