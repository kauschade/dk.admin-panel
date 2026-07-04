import { Elysia } from 'elysia';
import { and, eq, desc } from 'drizzle-orm';
import { authorize, type AuthContext } from '@dk/service-kit';
import { inventoryAdjustSchema } from '@dk/contracts';
import { uuidv7 } from '@dk/auth';
import { BadRequestError } from '@dk/errors';
import { db, schema } from '../db/client';
import { parse } from '../shared/validate';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';

export const inventoryRoutes = new Elysia({ name: 'inventory-routes' })
  .get('/inventory', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'inventory:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db
      .select({
        id: schema.inventoryItems.id,
        warehouseId: schema.inventoryItems.warehouseId,
        variantId: schema.inventoryItems.variantId,
        quantity: schema.inventoryItems.quantity,
        reserved: schema.inventoryItems.reserved,
        minStock: schema.inventoryItems.minStock,
        sku: schema.productVariants.sku,
        productName: schema.products.name,
        warehouseName: schema.warehouses.name,
      })
      .from(schema.inventoryItems)
      .leftJoin(schema.productVariants, eq(schema.productVariants.id, schema.inventoryItems.variantId))
      .leftJoin(schema.products, eq(schema.products.id, schema.productVariants.productId))
      .leftJoin(schema.warehouses, eq(schema.warehouses.id, schema.inventoryItems.warehouseId))
      .where(eq(schema.inventoryItems.companyId, companyId));
    return { data: rows.map((r) => ({ ...r, available: r.quantity - r.reserved })) };
  })

  .post('/inventory/adjust', async ({ auth, body, headers }) => {
    const ctx = authorize(auth as AuthContext, 'inventory:adjust');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(inventoryAdjustSchema, body);

    const [item] = await db
      .select()
      .from(schema.inventoryItems)
      .where(
        and(
          eq(schema.inventoryItems.companyId, companyId),
          eq(schema.inventoryItems.warehouseId, input.warehouseId),
          eq(schema.inventoryItems.variantId, input.variantId),
        ),
      );

    const current = item?.quantity ?? 0;
    const delta = input.type === 'in' ? input.quantity : input.type === 'out' ? -input.quantity : input.quantity - current;
    const next = current + delta;
    if (next < 0) throw new BadRequestError('Estoque não pode ficar negativo');

    if (item) {
      await db.update(schema.inventoryItems).set({ quantity: next, updatedAt: Date.now() }).where(eq(schema.inventoryItems.id, item.id));
    } else {
      await db.insert(schema.inventoryItems).values({
        id: uuidv7(),
        companyId,
        warehouseId: input.warehouseId,
        variantId: input.variantId,
        quantity: next,
        reserved: 0,
        minStock: 0,
      });
    }

    await db.insert(schema.inventoryMovements).values({
      id: uuidv7(),
      companyId,
      warehouseId: input.warehouseId,
      variantId: input.variantId,
      type: input.type,
      quantity: Math.abs(delta),
      reason: input.reason,
      referenceType: 'manual',
      createdBy: ctx.userId,
    });

    await audit(ctx, { action: 'adjust', resource: 'inventory', resourceId: input.variantId, after: { type: input.type, quantity: input.quantity, next } });
    return { data: { variantId: input.variantId, warehouseId: input.warehouseId, quantity: next } };
  })

  .get('/inventory/movements', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'inventory:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db
      .select()
      .from(schema.inventoryMovements)
      .where(eq(schema.inventoryMovements.companyId, companyId))
      .orderBy(desc(schema.inventoryMovements.createdAt))
      .limit(200);
    return { data: rows };
  });
