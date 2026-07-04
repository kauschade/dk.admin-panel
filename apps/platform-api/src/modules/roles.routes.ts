import { Elysia } from 'elysia';
import { and, eq, or, isNull, inArray } from 'drizzle-orm';
import { authorize, type AuthContext } from '@dk/service-kit';
import { roleCreateSchema, roleUpdateSchema, PERMISSIONS, permissionParts } from '@dk/contracts';
import { uuidv7 } from '@dk/auth';
import { NotFoundError, ForbiddenError, ConflictError } from '@dk/errors';
import { db, schema } from '../db/client';
import { parse } from '../shared/validate';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';
import { slugify } from '../shared/crud';

async function permsForRole(roleId: string): Promise<string[]> {
  const rows = await db.select().from(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, roleId));
  return rows.map((r) => r.permissionKey);
}

export const rolesRoutes = new Elysia({ name: 'roles-routes' })
  // Permission catalog
  .get('/permissions', ({ auth }) => {
    authorize(auth as AuthContext, 'permission:read');
    return { data: PERMISSIONS.map((key) => ({ key, ...permissionParts(key) })) };
  })

  // List roles: company roles + system roles
  .get('/roles', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'role:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db
      .select()
      .from(schema.roles)
      .where(or(eq(schema.roles.companyId, companyId), isNull(schema.roles.companyId)));
    const withCounts = await Promise.all(
      rows.map(async (r) => ({ ...r, permissions: await permsForRole(r.id) })),
    );
    return { data: withCounts };
  })

  .get('/roles/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'role:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [role] = await db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.id, params.id), or(eq(schema.roles.companyId, companyId), isNull(schema.roles.companyId))));
    if (!role) throw new NotFoundError('Perfil não encontrado');
    return { data: { ...role, permissions: await permsForRole(role.id) } };
  })

  .post('/roles', async ({ auth, body, headers, set }) => {
    const ctx = authorize(auth as AuthContext, 'role:create');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(roleCreateSchema, body);
    const validPerms = input.permissions.filter((p) => (PERMISSIONS as readonly string[]).includes(p));
    const id = uuidv7();
    await db.insert(schema.roles).values({
      id,
      companyId,
      name: input.name,
      slug: slugify(input.name),
      description: input.description,
      isSystem: 0,
      scope: 'company',
    });
    if (validPerms.length) {
      await db.insert(schema.rolePermissions).values(validPerms.map((permissionKey) => ({ roleId: id, permissionKey })));
    }
    await audit(ctx, { action: 'create', resource: 'role', resourceId: id, after: { ...input, permissions: validPerms } });
    set.status = 201;
    return { data: { id, ...input, permissions: validPerms } };
  })

  .patch('/roles/:id', async ({ auth, params, body, headers }) => {
    const ctx = authorize(auth as AuthContext, 'role:update');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [role] = await db.select().from(schema.roles).where(and(eq(schema.roles.id, params.id), eq(schema.roles.companyId, companyId)));
    if (!role) throw new NotFoundError('Perfil não encontrado');
    if (role.isSystem) throw new ForbiddenError('Perfis de sistema não podem ser editados');
    const input = parse(roleUpdateSchema, body);

    if (input.name) {
      await db.update(schema.roles).set({ name: input.name, description: input.description }).where(eq(schema.roles.id, role.id));
    }
    if (input.permissions) {
      const validPerms = input.permissions.filter((p) => (PERMISSIONS as readonly string[]).includes(p));
      await db.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, role.id));
      if (validPerms.length) {
        await db.insert(schema.rolePermissions).values(validPerms.map((permissionKey) => ({ roleId: role.id, permissionKey })));
      }
    }
    await audit(ctx, { action: 'update', resource: 'role', resourceId: role.id, after: input });
    return { data: { ...role, ...input } };
  })

  .delete('/roles/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'role:delete');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [role] = await db.select().from(schema.roles).where(and(eq(schema.roles.id, params.id), eq(schema.roles.companyId, companyId)));
    if (!role) throw new NotFoundError('Perfil não encontrado');
    if (role.isSystem) throw new ForbiddenError('Perfis de sistema não podem ser removidos');
    const [inUse] = await db.select().from(schema.userRoles).where(eq(schema.userRoles.roleId, role.id));
    if (inUse) throw new ConflictError('Perfil em uso por usuários');
    await db.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, role.id));
    await db.delete(schema.roles).where(eq(schema.roles.id, role.id));
    await audit(ctx, { action: 'delete', resource: 'role', resourceId: role.id, before: role });
    return { data: { id: role.id, deleted: true } };
  });

/** Helper reused by users module: resolve permission set from role ids. */
export async function resolvePermissions(roleIds: string[]): Promise<string[]> {
  if (!roleIds.length) return [];
  const rows = await db.select().from(schema.rolePermissions).where(inArray(schema.rolePermissions.roleId, roleIds));
  return [...new Set(rows.map((r) => r.permissionKey))];
}
