import { PERMISSIONS, type Permission } from './permissions';

export type RoleScope = 'platform' | 'company';

export interface SystemRoleDef {
  slug: string;
  name: string;
  description: string;
  scope: RoleScope;
  /** '*:*' means all permissions. */
  permissions: (Permission | '*:*')[];
}

const readOnly: Permission[] = PERMISSIONS.filter((p) => p.endsWith(':read')) as Permission[];

export const SYSTEM_ROLES: SystemRoleDef[] = [
  {
    slug: 'platform-admin',
    name: 'Platform Admin',
    description: 'Super administrador do SaaS. Acesso total cross-tenant.',
    scope: 'platform',
    permissions: ['*:*'],
  },
  {
    slug: 'platform-support',
    name: 'Platform Support',
    description: 'Suporte com leitura cross-tenant e impersonação auditada.',
    scope: 'platform',
    permissions: [...readOnly, 'company:manage_all', 'company:impersonate'],
  },
  {
    slug: 'company-admin',
    name: 'Company Admin',
    description: 'Administrador da empresa. Acesso total dentro do tenant.',
    scope: 'company',
    permissions: PERMISSIONS.filter(
      (p) => !p.startsWith('company:manage_all') && p !== 'company:impersonate' && !p.startsWith('license:manage') && !p.startsWith('plan:manage'),
    ) as Permission[],
  },
  {
    slug: 'manager',
    name: 'Manager',
    description: 'Gestão operacional: catálogo, pedidos, estoque, clientes, relatórios.',
    scope: 'company',
    permissions: [
      'dashboard:read',
      'company:read',
      'customer:read', 'customer:create', 'customer:update', 'customer:delete', 'customer:export',
      'product:read', 'product:create', 'product:update', 'product:delete', 'product:import', 'product:export',
      'category:read', 'category:create', 'category:update', 'category:delete',
      'brand:read', 'brand:create', 'brand:update', 'brand:delete',
      'warehouse:read', 'warehouse:create', 'warehouse:update',
      'inventory:read', 'inventory:adjust',
      'order:read', 'order:create', 'order:update', 'order:cancel', 'order:refund', 'order:change_status', 'order:export',
      'coupon:read', 'coupon:create', 'coupon:update', 'coupon:delete',
      'carrier:read', 'carrier:create', 'carrier:update',
      'shipping:read', 'shipping:create', 'shipping:update',
      'file:read', 'file:upload', 'file:delete',
      'report:read',
      'notification:read', 'notification:manage',
    ],
  },
  {
    slug: 'sales',
    name: 'Sales / Operator',
    description: 'Pedidos e clientes (criar/editar), leitura de catálogo e estoque.',
    scope: 'company',
    permissions: [
      'dashboard:read',
      'customer:read', 'customer:create', 'customer:update',
      'product:read', 'category:read', 'brand:read',
      'inventory:read',
      'order:read', 'order:create', 'order:update', 'order:change_status',
      'coupon:read',
      'file:read', 'file:upload',
      'report:read',
      'notification:read',
    ],
  },
  {
    slug: 'stock',
    name: 'Stock',
    description: 'Estoque e produtos (leitura + ajustes).',
    scope: 'company',
    permissions: [
      'dashboard:read',
      'product:read', 'product:update',
      'category:read', 'brand:read',
      'warehouse:read',
      'inventory:read', 'inventory:adjust',
      'file:read',
      'notification:read',
    ],
  },
  {
    slug: 'viewer',
    name: 'Viewer',
    description: 'Somente leitura nos módulos permitidos.',
    scope: 'company',
    permissions: [...readOnly.filter((p) => !['audit:read', 'logs:read'].includes(p))],
  },
];

export function resolveRolePermissions(slugs: string[]): string[] {
  const set = new Set<string>();
  for (const role of SYSTEM_ROLES) {
    if (slugs.includes(role.slug)) role.permissions.forEach((p) => set.add(p));
  }
  return [...set];
}
