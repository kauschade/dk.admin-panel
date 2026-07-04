/**
 * RBAC checking with wildcard support.
 *  - "*:*"        => superuser (platform admin)
 *  - "product:*"  => all actions on product
 *  - "product:read" exact match
 */
export function hasPermission(granted: string[], required: string): boolean {
  if (!required) return true;
  if (granted.includes('*:*')) return true;
  if (granted.includes(required)) return true;

  const [resource] = required.split(':');
  if (granted.includes(`${resource}:*`)) return true;

  return false;
}

export function hasAnyPermission(granted: string[], required: string[]): boolean {
  return required.some((p) => hasPermission(granted, p));
}

export function hasAllPermissions(granted: string[], required: string[]): boolean {
  return required.every((p) => hasPermission(granted, p));
}
