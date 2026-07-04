/** Canonical catalog of permissions (resource:action). Seeded into the DB. */
export const PERMISSIONS = [
  'dashboard:read',

  'company:read',
  'company:update',
  'company:manage_all',
  'company:impersonate',

  'user:read',
  'user:create',
  'user:update',
  'user:delete',
  'user:invite',
  'user:manage_sessions',
  'user:reset_password',

  'role:read',
  'role:create',
  'role:update',
  'role:delete',

  'permission:read',

  'customer:read',
  'customer:create',
  'customer:update',
  'customer:delete',
  'customer:export',

  'product:read',
  'product:create',
  'product:update',
  'product:delete',
  'product:import',
  'product:export',

  'category:read',
  'category:create',
  'category:update',
  'category:delete',

  'brand:read',
  'brand:create',
  'brand:update',
  'brand:delete',

  'warehouse:read',
  'warehouse:create',
  'warehouse:update',
  'warehouse:delete',

  'inventory:read',
  'inventory:adjust',

  'order:read',
  'order:create',
  'order:update',
  'order:delete',
  'order:cancel',
  'order:refund',
  'order:change_status',
  'order:export',

  'coupon:read',
  'coupon:create',
  'coupon:update',
  'coupon:delete',

  'carrier:read',
  'carrier:create',
  'carrier:update',
  'carrier:delete',

  'shipping:read',
  'shipping:create',
  'shipping:update',
  'shipping:delete',

  'settings:read',
  'settings:update',

  'integration:read',
  'integration:create',
  'integration:update',
  'integration:delete',

  'file:read',
  'file:upload',
  'file:delete',

  'report:read',
  'audit:read',
  'logs:read',
  'notification:read',
  'notification:manage',

  'license:read',
  'license:manage',
  'plan:read',
  'plan:manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function permissionParts(p: string): { resource: string; action: string } {
  const [resource, action] = p.split(':');
  return { resource, action };
}
