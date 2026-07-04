import { Elysia } from 'elysia';
import { and, eq, isNull, desc, sql, inArray } from 'drizzle-orm';
import { authorize, type AuthContext } from '@dk/service-kit';
import { settingUpdateSchema } from '@dk/contracts';
import { uuidv7 } from '@dk/auth';
import { db, schema } from '../db/client';
import { parse } from '../shared/validate';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';

export const miscRoutes = new Elysia({ name: 'misc-routes' })
  /* ----------------------------- Settings ----------------------------- */
  .get('/settings', async ({ auth, headers, query }) => {
    const ctx = authorize(auth as AuthContext, 'settings:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db.select().from(schema.settings).where(eq(schema.settings.companyId, companyId));
    const ns = (query as { namespace?: string }).namespace;
    return { data: ns ? rows.filter((r) => r.namespace === ns) : rows };
  })
  .patch('/settings', async ({ auth, body, headers }) => {
    const ctx = authorize(auth as AuthContext, 'settings:update');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(settingUpdateSchema, body);
    await db
      .insert(schema.settings)
      .values({ id: uuidv7(), companyId, namespace: input.namespace, key: input.key, value: input.value, updatedBy: ctx.userId })
      .onConflictDoUpdate({
        target: [schema.settings.companyId, schema.settings.namespace, schema.settings.key],
        set: { value: input.value, updatedBy: ctx.userId, updatedAt: Date.now() },
      });
    await audit(ctx, { action: 'update', resource: 'settings', resourceId: `${input.namespace}.${input.key}`, after: input });
    return { data: input };
  })

  /* ----------------------------- Dashboard ---------------------------- */
  .get('/dashboard', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'dashboard:read');
    const companyId = companyScope(ctx, headers['x-company-id']);

    const [orders] = await db
      .select({ count: sql<number>`count(*)`, revenue: sql<number>`coalesce(sum(case when ${schema.orders.paymentStatus} = 'paid' then ${schema.orders.grandTotal} else 0 end), 0)` })
      .from(schema.orders)
      .where(and(eq(schema.orders.companyId, companyId), isNull(schema.orders.deletedAt)));

    const [customers] = await db.select({ count: sql<number>`count(*)` }).from(schema.customers).where(and(eq(schema.customers.companyId, companyId), isNull(schema.customers.deletedAt)));
    const [productsCount] = await db.select({ count: sql<number>`count(*)` }).from(schema.products).where(and(eq(schema.products.companyId, companyId), isNull(schema.products.deletedAt)));

    const byStatus = await db
      .select({ status: schema.orders.status, count: sql<number>`count(*)` })
      .from(schema.orders)
      .where(and(eq(schema.orders.companyId, companyId), isNull(schema.orders.deletedAt)))
      .groupBy(schema.orders.status);

    const recent = await db
      .select({ id: schema.orders.id, number: schema.orders.number, status: schema.orders.status, grandTotal: schema.orders.grandTotal, createdAt: schema.orders.createdAt })
      .from(schema.orders)
      .where(and(eq(schema.orders.companyId, companyId), isNull(schema.orders.deletedAt)))
      .orderBy(desc(schema.orders.createdAt))
      .limit(5);

    return {
      data: {
        totalOrders: Number(orders.count),
        revenue: Number(orders.revenue),
        totalCustomers: Number(customers.count),
        totalProducts: Number(productsCount.count),
        ordersByStatus: byStatus.map((s) => ({ status: s.status, count: Number(s.count) })),
        recentOrders: recent,
      },
    };
  })

  /* ------------------------------ Reports ----------------------------- */
  .get('/reports/sales', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'report:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [totals] = await db
      .select({ orders: sql<number>`count(*)`, revenue: sql<number>`coalesce(sum(${schema.orders.grandTotal}),0)`, discounts: sql<number>`coalesce(sum(${schema.orders.discountTotal}),0)` })
      .from(schema.orders)
      .where(and(eq(schema.orders.companyId, companyId), isNull(schema.orders.deletedAt)));
    return { data: { orders: Number(totals.orders), revenue: Number(totals.revenue), discounts: Number(totals.discounts) } };
  })

  /* ------------------------------ Audit ------------------------------- */
  .get('/audit-logs', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'audit:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.companyId, companyId)).orderBy(desc(schema.auditLogs.createdAt)).limit(200);
    return { data: rows };
  })
  .get('/logs', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'logs:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db.select().from(schema.activityLogs).where(eq(schema.activityLogs.companyId, companyId)).orderBy(desc(schema.activityLogs.createdAt)).limit(200);
    return { data: rows };
  })

  /* --------------------------- Notifications -------------------------- */
  .get('/notifications', async ({ auth }) => {
    const ctx = auth as AuthContext;
    if (!ctx) return { data: [] };
    const rows = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, ctx.userId)).orderBy(desc(schema.notifications.createdAt)).limit(50);
    return { data: rows };
  })
  .patch('/notifications/:id/read', async ({ auth, params }) => {
    const ctx = auth as AuthContext;
    await db.update(schema.notifications).set({ readAt: Date.now() }).where(and(eq(schema.notifications.id, params.id), eq(schema.notifications.userId, ctx.userId)));
    return { data: { id: params.id, read: true } };
  })
  .patch('/notifications/read-all', async ({ auth }) => {
    const ctx = auth as AuthContext;
    await db.update(schema.notifications).set({ readAt: Date.now() }).where(and(eq(schema.notifications.userId, ctx.userId), isNull(schema.notifications.readAt)));
    return { data: { read: true } };
  });
