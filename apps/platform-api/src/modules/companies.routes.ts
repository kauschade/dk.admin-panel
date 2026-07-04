import { Elysia } from 'elysia';
import { z } from 'zod';
import { and, eq, isNull, sql, desc } from 'drizzle-orm';
import { authorize, type AuthContext } from '@dk/service-kit';
import { companyCreateSchema, companyUpdateSchema, addressSchema, paginationSchema } from '@dk/contracts';
import { uuidv7, hashPassword } from '@dk/auth';
import { NotFoundError, ConflictError, ForbiddenError } from '@dk/errors';
import { db, schema } from '../db/client';
import { parse } from '../shared/validate';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';
import { commercial } from '../shared/commercial-client';

const onboardSchema = companyCreateSchema.extend({
  admin: z.object({
    name: z.string().min(2).max(120),
    email: z.string().email(),
    password: z.string().min(8).max(128),
  }),
  planId: z.string().optional(),
  seats: z.number().int().positive().optional(),
});

export const companiesRoutes = new Elysia({ name: 'companies-routes' })
  // Platform admin: list all companies
  .get('/companies', async ({ auth, query }) => {
    const ctx = authorize(auth as AuthContext, 'company:manage_all');
    const p = parse(paginationSchema, query);
    const where = isNull(schema.companies.deletedAt);
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(schema.companies).where(where);
    const rows = await db.select().from(schema.companies).where(where).orderBy(desc(schema.companies.createdAt)).limit(p.limit).offset((p.page - 1) * p.limit);
    return { data: rows, meta: { page: p.page, limit: p.limit, total: Number(count), totalPages: Math.ceil(Number(count) / p.limit) } };
  })

  .get('/companies/:id', async ({ auth, params }) => {
    authorize(auth as AuthContext, 'company:manage_all');
    const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, params.id));
    if (!c) throw new NotFoundError('Empresa não encontrada');
    return { data: c };
  })

  // Onboarding: create company + first admin + commercial license/status
  .post('/companies', async ({ auth, body, set }) => {
    const ctx = authorize(auth as AuthContext, 'company:manage_all');
    const input = parse(onboardSchema, body);

    const [dupe] = await db.select().from(schema.companies).where(eq(schema.companies.cnpj, input.cnpj));
    if (dupe) throw new ConflictError('CNPJ já cadastrado');

    // Validate CNPJ via commercial
    const cnpjCheck = await commercial.validateCnpj(ctx, input.cnpj);
    if (!cnpjCheck.valid) throw new ConflictError('CNPJ inválido');

    const companyId = uuidv7();
    await db.insert(schema.companies).values({
      id: companyId,
      legalName: input.legalName,
      tradeName: input.tradeName,
      cnpj: input.cnpj,
      email: input.email,
      phone: input.phone,
      status: 'active',
      defaultCurrency: input.defaultCurrency,
      timezone: input.timezone,
    });

    // Company Admin role for this tenant (clone of system company-admin permissions)
    const [sysAdmin] = await db.select().from(schema.roles).where(and(eq(schema.roles.slug, 'company-admin'), isNull(schema.roles.companyId)));
    const roleId = uuidv7();
    await db.insert(schema.roles).values({ id: roleId, companyId, name: 'Company Admin', slug: 'company-admin', description: 'Administrador da empresa', isSystem: 1, scope: 'company' });
    if (sysAdmin) {
      const perms = await db.select().from(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, sysAdmin.id));
      if (perms.length) await db.insert(schema.rolePermissions).values(perms.map((p) => ({ roleId, permissionKey: p.permissionKey })));
    }

    // First admin user
    const userId = uuidv7();
    await db.insert(schema.users).values({
      id: userId,
      companyId,
      name: input.admin.name,
      email: input.admin.email,
      passwordHash: await hashPassword(input.admin.password),
      status: 'active',
      isPlatformAdmin: 0,
    });
    await db.insert(schema.userRoles).values({ userId, roleId, companyId });

    // Default warehouse
    await db.insert(schema.warehouses).values({ id: uuidv7(), companyId, name: 'Depósito Principal', code: 'MAIN', isDefault: 1, isActive: 1 });

    // Commercial: license + active status
    const plans = await commercial.listPlans(ctx);
    const planId = input.planId ?? plans[0]?.id;
    if (planId) {
      await commercial.upsertLicense(ctx, companyId, { planId, seats: input.seats ?? 5, status: 'active' });
      await commercial.setStatus(ctx, companyId, true, 'onboarding');
    }

    await audit(ctx, { action: 'create', resource: 'company', resourceId: companyId, after: { tradeName: input.tradeName } });
    set.status = 201;
    return { data: { id: companyId, tradeName: input.tradeName, adminUserId: userId } };
  })

  // Current tenant
  .get('/companies/me/info', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'company:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, companyId));
    if (!c) throw new NotFoundError('Empresa não encontrada');
    const addresses = await db.select().from(schema.companyAddresses).where(eq(schema.companyAddresses.companyId, companyId));
    let eligibility = null;
    try {
      eligibility = await commercial.eligibility(ctx, companyId);
    } catch {
      /* commercial optional for read */
    }
    return { data: { ...c, addresses, eligibility } };
  })

  .patch('/companies/me/info', async ({ auth, body, headers }) => {
    const ctx = authorize(auth as AuthContext, 'company:update');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(companyUpdateSchema, body);
    const [current] = await db.select().from(schema.companies).where(eq(schema.companies.id, companyId));
    if (!current) throw new NotFoundError('Empresa não encontrada');
    await db.update(schema.companies).set(input).where(eq(schema.companies.id, companyId));
    await audit(ctx, { action: 'update', resource: 'company', resourceId: companyId, before: current, after: input });
    return { data: { id: companyId, ...input } };
  })

  .get('/companies/me/addresses', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'company:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    return { data: await db.select().from(schema.companyAddresses).where(eq(schema.companyAddresses.companyId, companyId)) };
  })

  .post('/companies/me/addresses', async ({ auth, body, headers, set }) => {
    const ctx = authorize(auth as AuthContext, 'company:update');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(addressSchema, body);
    const id = uuidv7();
    await db.insert(schema.companyAddresses).values({ id, companyId, ...input, isDefault: input.isDefault ? 1 : 0 });
    set.status = 201;
    return { data: { id, ...input } };
  });
