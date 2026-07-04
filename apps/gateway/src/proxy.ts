import { Elysia } from 'elysia';
import { loadEnv } from '@dk/config';
import { signServiceToken, uuidv7, hasPermission } from '@dk/auth';
import { ForbiddenError } from '@dk/errors';
import { verifyRequest, type Principal } from './verify-access';

const env = loadEnv();

/** Map a URL path segment to an RBAC resource for coarse gateway checks. */
const RESOURCE_MAP: Record<string, string> = {
  products: 'product',
  categories: 'category',
  brands: 'brand',
  customers: 'customer',
  users: 'user',
  roles: 'role',
  permissions: 'permission',
  orders: 'order',
  coupons: 'coupon',
  carriers: 'carrier',
  warehouses: 'warehouse',
  inventory: 'inventory',
  'shipping-methods': 'shipping',
  companies: 'company',
  settings: 'settings',
  files: 'file',
  'audit-logs': 'audit',
  logs: 'logs',
  reports: 'report',
  dashboard: 'dashboard',
  integrations: 'integration',
  plans: 'plan',
  features: 'plan',
  licenses: 'license',
};

/** Coarse check: user must hold at least one permission on the target resource. Services enforce the fine action. */
function coarseAuthorize(p: Principal, subPath: string) {
  if (p.isPlatformAdmin) return;
  const segment = subPath.split('/').filter(Boolean)[0];
  if (!segment) return;
  const resource = RESOURCE_MAP[segment];
  if (!resource) return; // unmapped (e.g. notifications, internal) -> let service decide
  if (resource === 'notification') return;
  const holdsAny = p.permissions.some((perm) => perm === '*:*' || perm.startsWith(`${resource}:`)) || hasPermission(p.permissions, `${resource}:read`);
  if (!holdsAny) throw new ForbiddenError(`Sem acesso ao recurso: ${resource}`);
}

async function forward(target: string, subPath: string, p: Principal, request: Request, clientCompanyId?: string) {
  const traceId = uuidv7();
  const serviceToken = await signServiceToken(
    { sub: p.userId, companyId: p.companyId, roles: p.roles, permissions: p.permissions, isPlatformAdmin: p.isPlatformAdmin, traceId },
    env.SERVICE_JWT_SECRET,
    30,
  );

  const url = new URL(request.url);
  const targetUrl = `${target}${subPath}${url.search}`;

  const method = request.method;
  const hasBody = !['GET', 'HEAD'].includes(method);

  const headers: Record<string, string> = {
    authorization: `Bearer ${serviceToken}`,
    'x-request-id': traceId,
    'x-user-id': p.userId,
  };
  // Platform admins can target a tenant via header; regular users are pinned to their company.
  const companyId = p.companyId ?? (p.isPlatformAdmin ? clientCompanyId : undefined);
  if (companyId) headers['x-company-id'] = companyId;
  const contentType = request.headers.get('content-type');
  if (contentType) headers['content-type'] = contentType;
  // Pass through safelisted client headers.
  const idem = request.headers.get('idempotency-key');
  if (idem) headers['idempotency-key'] = idem;

  const res = await fetch(targetUrl, {
    method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    signal: AbortSignal.timeout(15000),
  });

  const respBody = await res.arrayBuffer();
  return new Response(respBody, { status: res.status, headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' } });
}

export const proxyRoutes = new Elysia()
  .all('/api/v1/platform/*', async ({ request, headers, params }) => {
    const p = await verifyRequest(headers['authorization']);
    const subPath = '/' + (params['*'] ?? '');
    // Block direct access to internal endpoints from the outside.
    if (subPath.startsWith('/internal')) throw new ForbiddenError('Rota interna');
    coarseAuthorize(p, subPath);
    return forward(env.PLATFORM_API_URL, subPath, p, request, headers['x-company-id']);
  })
  .all('/api/v1/commercial/*', async ({ request, headers, params }) => {
    const p = await verifyRequest(headers['authorization']);
    const subPath = '/' + (params['*'] ?? '');
    coarseAuthorize(p, subPath);
    return forward(env.COMMERCIAL_API_URL, subPath, p, request, headers['x-company-id']);
  });
