import { Elysia, t } from 'elysia';
import { and, eq, isNull, gt, inArray } from 'drizzle-orm';
import { assertAuth, type AuthContext } from '@dk/service-kit';
import { hashPassword, sha256 } from '@dk/auth';
import { NotFoundError, BadRequestError } from '@dk/errors';
import { db, schema } from '../db/client';

/** Resolve a user's roles (slugs) and effective permission set. */
async function resolveUserAccess(userId: string, isPlatformAdmin: boolean) {
  const roleRows = await db
    .select({ id: schema.roles.id, slug: schema.roles.slug })
    .from(schema.userRoles)
    .innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId))
    .where(eq(schema.userRoles.userId, userId));
  const roleSlugs = roleRows.map((r) => r.slug);

  let permissions: string[] = [];
  if (isPlatformAdmin) {
    permissions = ['*:*'];
  } else if (roleRows.length) {
    const permRows = await db
      .select({ key: schema.rolePermissions.permissionKey })
      .from(schema.rolePermissions)
      .where(inArray(schema.rolePermissions.roleId, roleRows.map((r) => r.id)));
    permissions = [...new Set(permRows.map((p) => p.key))];
  }
  return { roleSlugs, permissions };
}

/**
 * Internal auth endpoints consumed ONLY by the gateway (valid service token required).
 * These expose password hashes / security fields, so network isolation + token are mandatory.
 */
export const internalAuthRoutes = new Elysia({ name: 'internal-auth-routes', prefix: '/internal' })
  .post(
    '/users/by-email',
    async ({ auth, body }) => {
      assertAuth(auth as AuthContext);
      const [user] = await db.select().from(schema.users).where(and(eq(schema.users.email, body.email), isNull(schema.users.deletedAt)));
      if (!user) throw new NotFoundError('Usuário não encontrado');
      const { permissions, roleSlugs } = await resolveUserAccess(user.id, !!user.isPlatformAdmin);
      let company = null;
      if (user.companyId) {
        const [c] = await db.select({ id: schema.companies.id, tradeName: schema.companies.tradeName, status: schema.companies.status }).from(schema.companies).where(eq(schema.companies.id, user.companyId));
        company = c ?? null;
      }
      return {
        data: {
          id: user.id,
          name: user.name,
          email: user.email,
          companyId: user.companyId,
          isPlatformAdmin: !!user.isPlatformAdmin,
          status: user.status,
          passwordHash: user.passwordHash,
          tokenVersion: user.tokenVersion,
          mfaEnabled: !!user.mfaEnabled,
          roles: roleSlugs,
          permissions,
          company,
        },
      };
    },
    { body: t.Object({ email: t.String() }) },
  )

  .get('/users/:id/security', async ({ auth, params }) => {
    assertAuth(auth as AuthContext);
    const [user] = await db.select().from(schema.users).where(and(eq(schema.users.id, params.id), isNull(schema.users.deletedAt)));
    if (!user) throw new NotFoundError('Usuário não encontrado');
    const { permissions, roleSlugs } = await resolveUserAccess(user.id, !!user.isPlatformAdmin);
    return {
      data: {
        id: user.id,
        companyId: user.companyId,
        isPlatformAdmin: !!user.isPlatformAdmin,
        status: user.status,
        tokenVersion: user.tokenVersion,
        roles: roleSlugs,
        permissions,
      },
    };
  })

  .post('/users/:id/touch-login', async ({ auth, params }) => {
    assertAuth(auth as AuthContext);
    await db.update(schema.users).set({ lastLoginAt: Date.now() }).where(eq(schema.users.id, params.id));
    return { data: { ok: true } };
  })

  .post(
    '/invites/accept',
    async ({ auth, body }) => {
      assertAuth(auth as AuthContext);
      const tokenHash = await sha256(body.token);
      const [invite] = await db
        .select()
        .from(schema.userInvitations)
        .where(and(eq(schema.userInvitations.tokenHash, tokenHash), isNull(schema.userInvitations.acceptedAt), gt(schema.userInvitations.expiresAt, Date.now())));
      if (!invite) throw new BadRequestError('Convite inválido ou expirado');
      const [user] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, invite.companyId), eq(schema.users.email, invite.email)));
      if (!user) throw new NotFoundError('Usuário do convite não encontrado');
      await db.update(schema.users).set({ name: body.name, passwordHash: await hashPassword(body.password), status: 'active' }).where(eq(schema.users.id, user.id));
      await db.update(schema.userInvitations).set({ acceptedAt: Date.now() }).where(eq(schema.userInvitations.id, invite.id));
      return { data: { id: user.id, email: user.email } };
    },
    { body: t.Object({ token: t.String(), name: t.String(), password: t.String() }) },
  )

  .post(
    '/password/reset',
    async ({ auth, body }) => {
      assertAuth(auth as AuthContext);
      const tokenHash = await sha256(body.token);
      const [reset] = await db
        .select()
        .from(schema.passwordResets)
        .where(and(eq(schema.passwordResets.tokenHash, tokenHash), isNull(schema.passwordResets.usedAt), gt(schema.passwordResets.expiresAt, Date.now())));
      if (!reset) throw new BadRequestError('Token inválido ou expirado');
      const [user] = await db.select().from(schema.users).where(eq(schema.users.id, reset.userId));
      if (!user) throw new NotFoundError('Usuário não encontrado');
      await db.update(schema.users).set({ passwordHash: await hashPassword(body.password), tokenVersion: user.tokenVersion + 1 }).where(eq(schema.users.id, user.id));
      await db.update(schema.passwordResets).set({ usedAt: Date.now() }).where(eq(schema.passwordResets.id, reset.id));
      return { data: { id: user.id } };
    },
    { body: t.Object({ token: t.String(), password: t.String() }) },
  );
