import { Elysia } from 'elysia';
import { and, eq, isNull, desc, sql } from 'drizzle-orm';
import { authorize, type AuthContext } from '@dk/service-kit';
import { orderCreateSchema, orderStatusSchema, paginationSchema } from '@dk/contracts';
import { NotFoundError } from '@dk/errors';
import { db, schema } from '../db/client';
import { parse } from '../shared/validate';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';
import { createOrder, changeStatus, loadOrder } from './orders.service';

async function idempotent(companyId: string, key: string | undefined, run: () => Promise<unknown>) {
  if (!key) return run();
  const [existing] = await db.select().from(schema.idempotencyKeys).where(eq(schema.idempotencyKeys.key, key));
  if (existing?.responseJson) return JSON.parse(existing.responseJson);
  const result = await run();
  await db.insert(schema.idempotencyKeys).values({
    key,
    companyId,
    endpoint: 'orders.create',
    responseJson: JSON.stringify(result),
    statusCode: 201,
    expiresAt: Date.now() + 1000 * 60 * 60 * 24,
  }).onConflictDoNothing();
  return result;
}

export const ordersRoutes = new Elysia({ name: 'orders-routes' })
  .get('/orders', async ({ auth, query, headers }) => {
    const ctx = authorize(auth as AuthContext, 'order:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const p = parse(paginationSchema, query);
    const where = and(eq(schema.orders.companyId, companyId), isNull(schema.orders.deletedAt))!;
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(schema.orders).where(where);
    const rows = await db
      .select()
      .from(schema.orders)
      .where(where)
      .orderBy(desc(schema.orders.createdAt))
      .limit(p.limit)
      .offset((p.page - 1) * p.limit);
    return { data: rows, meta: { page: p.page, limit: p.limit, total: Number(count), totalPages: Math.ceil(Number(count) / p.limit) } };
  })

  .get('/orders/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'order:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const order = await loadOrder(companyId, params.id);
    if (!order) throw new NotFoundError('Pedido não encontrado');
    return { data: order };
  })

  .post('/orders', async ({ auth, body, headers, set }) => {
    const ctx = authorize(auth as AuthContext, 'order:create');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(orderCreateSchema, body);
    const result = await idempotent(companyId, headers['idempotency-key'], async () => {
      const order = await createOrder(companyId, ctx.userId, input);
      await audit(ctx, { action: 'create', resource: 'order', resourceId: order!.id, after: { number: order!.number, total: order!.grandTotal } });
      return order;
    });
    set.status = 201;
    return { data: result };
  })

  .post('/orders/:id/status', async ({ auth, params, body, headers }) => {
    const ctx = authorize(auth as AuthContext, 'order:change_status');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(orderStatusSchema, body);
    const order = await changeStatus(companyId, ctx.userId, params.id, input.status, input.note);
    await audit(ctx, { action: 'change_status', resource: 'order', resourceId: params.id, after: { status: input.status } });
    return { data: order };
  })

  .post('/orders/:id/cancel', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'order:cancel');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const order = await changeStatus(companyId, ctx.userId, params.id, 'canceled', 'Cancelado pelo operador');
    await audit(ctx, { action: 'cancel', resource: 'order', resourceId: params.id });
    return { data: order };
  })

  .post('/orders/:id/refund', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'order:refund');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const order = await changeStatus(companyId, ctx.userId, params.id, 'refunded', 'Estorno');
    await audit(ctx, { action: 'refund', resource: 'order', resourceId: params.id });
    return { data: order };
  });
