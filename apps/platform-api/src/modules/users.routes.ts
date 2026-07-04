import { Elysia } from 'elysia';
import { and, eq, isNull, ne, sql, inArray } from 'drizzle-orm';
import { authorize, type AuthContext } from '@dk/service-kit';
import { userCreateSchema, userUpdateSchema } from '@dk/contracts';
import { uuidv7, randomToken, sha256 } from '@dk/auth';
import { NotFoundError, ForbiddenError, ConflictError } from '@dk/errors';
import { db, schema } from '../db/client';
import { parse } from '../shared/validate';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';
import { commercial } from '../shared/commercial-client';

const INVITE_TTL = 1000 * 60 * 60 * 48;

async function rolesOf(userId: string) {
  return db
    .select({ id: schema.roles.id, name: schema.roles.name, slug: schema.roles.slug })
    .from(schema.userRoles)
    .innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId))
    .where(eq(schema.userRoles.userId, userId));
}

function publicUser(u: typeof schema.users.$inferSelect) {
  const { passwordHash, mfaSecret, ...rest } = u;
  return rest;
}

export const usersRoutes = new Elysia({ name: 'users-routes' })
  .get('/users', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'user:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.companyId, companyId), isNull(schema.users.deletedAt)));
    const data = await Promise.all(rows.map(async (u) => ({ ...publicUser(u), roles: await rolesOf(u.id) })));
    return { data };
  })

  .get('/users/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'user:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, params.id), eq(schema.users.companyId, companyId)));
    if (!u) throw new NotFoundError('Usuário não encontrado');
    return { data: { ...publicUser(u), roles: await rolesOf(u.id) } };
  })

  .post('/users', async ({ auth, body, headers, set }) => {
    const ctx = authorize(auth as AuthContext, 'user:create');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(userCreateSchema, body);

    // Enforce seat limit via Commercial API
    const eligibility = await commercial.eligibility(ctx, companyId);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.users)
      .where(and(eq(schema.users.companyId, companyId), isNull(schema.users.deletedAt), ne(schema.users.status, 'blocked')));
    if (eligibility.seats > 0 && Number(count) >= eligibility.seats) {
      throw new ForbiddenError(`Limite de usuários do plano atingido (${eligibility.seats})`);
    }

    const [dupe] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, companyId), eq(schema.users.email, input.email)));
    if (dupe) throw new ConflictError('E-mail já cadastrado');

    const id = uuidv7();
    await db.insert(schema.users).values({
      id,
      companyId,
      name: input.name,
      email: input.email,
      phone: input.phone,
      status: 'invited',
      isPlatformAdmin: 0,
    });
    if (input.roleIds.length) {
      const valid = await db.select().from(schema.roles).where(inArray(schema.roles.id, input.roleIds));
      await db.insert(schema.userRoles).values(valid.map((r) => ({ userId: id, roleId: r.id, companyId })));
    }

    // Invitation token (in dev, returned in response; in prod, emailed)
    const token = randomToken();
    await db.insert(schema.userInvitations).values({
      companyId,
      email: input.email,
      tokenHash: await sha256(token),
      invitedBy: ctx.userId,
      expiresAt: Date.now() + INVITE_TTL,
    });

    await audit(ctx, { action: 'invite', resource: 'user', resourceId: id, after: { email: input.email } });
    set.status = 201;
    return { data: { id, email: input.email }, inviteToken: token };
  })

  .patch('/users/:id', async ({ auth, params, body, headers }) => {
    const ctx = authorize(auth as AuthContext, 'user:update');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, params.id), eq(schema.users.companyId, companyId)));
    if (!u) throw new NotFoundError('Usuário não encontrado');
    const input = parse(userUpdateSchema, body);

    await db
      .update(schema.users)
      .set({
        name: input.name ?? u.name,
        phone: input.phone ?? u.phone,
        status: input.status ?? u.status,
        tokenVersion: input.roleIds || input.status ? u.tokenVersion + 1 : u.tokenVersion, // invalidate tokens on role/status change
      })
      .where(eq(schema.users.id, u.id));

    if (input.roleIds) {
      await db.delete(schema.userRoles).where(eq(schema.userRoles.userId, u.id));
      const valid = await db.select().from(schema.roles).where(inArray(schema.roles.id, input.roleIds));
      if (valid.length) await db.insert(schema.userRoles).values(valid.map((r) => ({ userId: u.id, roleId: r.id, companyId })));
    }
    await audit(ctx, { action: 'update', resource: 'user', resourceId: u.id, before: publicUser(u), after: input });
    return { data: { id: u.id, ...input } };
  })

  .delete('/users/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'user:delete');
    const companyId = companyScope(ctx, headers['x-company-id']);
    if (params.id === ctx.userId) throw new ForbiddenError('Você não pode excluir a si mesmo');
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, params.id), eq(schema.users.companyId, companyId)));
    if (!u) throw new NotFoundError('Usuário não encontrado');
    await db.update(schema.users).set({ deletedAt: Date.now(), status: 'inactive' }).where(eq(schema.users.id, u.id));
    await audit(ctx, { action: 'delete', resource: 'user', resourceId: u.id, before: publicUser(u) });
    return { data: { id: u.id, deleted: true } };
  })

  .post('/users/:id/reset-password', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'user:reset_password');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, params.id), eq(schema.users.companyId, companyId)));
    if (!u) throw new NotFoundError('Usuário não encontrado');
    const token = randomToken();
    await db.insert(schema.passwordResets).values({
      userId: u.id,
      tokenHash: await sha256(token),
      expiresAt: Date.now() + 1000 * 60 * 60,
    });
    await audit(ctx, { action: 'reset_password', resource: 'user', resourceId: u.id });
    return { data: { id: u.id }, resetToken: token };
  })

  .post('/users/:id/block', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'user:update');
    const companyId = companyScope(ctx, headers['x-company-id']);
    if (params.id === ctx.userId) throw new ForbiddenError('Você não pode bloquear a si mesmo');
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, params.id), eq(schema.users.companyId, companyId)));
    if (!u) throw new NotFoundError('Usuário não encontrado');
    await db.update(schema.users).set({ status: 'blocked', tokenVersion: u.tokenVersion + 1 }).where(eq(schema.users.id, u.id));
    await audit(ctx, { action: 'block', resource: 'user', resourceId: u.id });
    return { data: { id: u.id, status: 'blocked' } };
  });
