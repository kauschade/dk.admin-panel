import { and, eq, isNull, sql } from 'drizzle-orm';
import { uuidv7 } from '@dk/auth';
import { BadRequestError, ConflictError, NotFoundError } from '@dk/errors';
import { db, schema } from '../db/client';

/** Allowed order status transitions (state machine). */
export const ORDER_TRANSITIONS: Record<string, string[]> = {
  pending: ['paid', 'canceled'],
  paid: ['processing', 'canceled', 'refunded'],
  processing: ['shipped', 'canceled'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  canceled: [],
  refunded: [],
};

export function assertTransition(from: string, to: string) {
  if (from === to) return;
  if (!ORDER_TRANSITIONS[from]?.includes(to)) {
    throw new ConflictError(`Transição inválida: ${from} → ${to}`);
  }
}

async function defaultWarehouse(companyId: string): Promise<string> {
  const [wh] =
    (await db
      .select()
      .from(schema.warehouses)
      .where(and(eq(schema.warehouses.companyId, companyId), eq(schema.warehouses.isDefault, 1), isNull(schema.warehouses.deletedAt)))) ?? [];
  if (wh) return wh.id;
  const [first] = await db
    .select()
    .from(schema.warehouses)
    .where(and(eq(schema.warehouses.companyId, companyId), isNull(schema.warehouses.deletedAt)));
  if (!first) throw new BadRequestError('Nenhum depósito cadastrado');
  return first.id;
}

async function getInventory(companyId: string, warehouseId: string, variantId: string) {
  const [item] = await db
    .select()
    .from(schema.inventoryItems)
    .where(
      and(
        eq(schema.inventoryItems.companyId, companyId),
        eq(schema.inventoryItems.warehouseId, warehouseId),
        eq(schema.inventoryItems.variantId, variantId),
      ),
    );
  return item ?? null;
}

async function move(companyId: string, warehouseId: string, variantId: string, type: string, qty: number, orderId: string, userId: string) {
  await db.insert(schema.inventoryMovements).values({
    id: uuidv7(),
    companyId,
    warehouseId,
    variantId,
    type,
    quantity: qty,
    referenceType: 'order',
    referenceId: orderId,
    createdBy: userId,
  });
}

export interface CreateOrderInput {
  customerId: string;
  items: { variantId: string; quantity: number }[];
  couponCode?: string;
  shippingMethodId?: string;
  shippingAddress?: unknown;
  notes?: string;
}

export async function createOrder(companyId: string, userId: string, input: CreateOrderInput) {
  const [customer] = await db
    .select()
    .from(schema.customers)
    .where(and(eq(schema.customers.companyId, companyId), eq(schema.customers.id, input.customerId), isNull(schema.customers.deletedAt)));
  if (!customer) throw new NotFoundError('Cliente não encontrado');

  const warehouseId = await defaultWarehouse(companyId);

  // Build line items with price snapshot + stock check
  const lines: { variantId: string; productName: string; sku: string; unitPrice: number; quantity: number; total: number }[] = [];
  for (const it of input.items) {
    const [variant] = await db
      .select()
      .from(schema.productVariants)
      .where(and(eq(schema.productVariants.companyId, companyId), eq(schema.productVariants.id, it.variantId)));
    if (!variant) throw new NotFoundError(`Variante ${it.variantId} não encontrada`);
    const [product] = await db.select().from(schema.products).where(eq(schema.products.id, variant.productId));

    const inv = await getInventory(companyId, warehouseId, it.variantId);
    const available = (inv?.quantity ?? 0) - (inv?.reserved ?? 0);
    if (available < it.quantity) {
      throw new BadRequestError(`Estoque insuficiente para ${product?.name ?? variant.sku} (disponível: ${available})`);
    }
    lines.push({
      variantId: it.variantId,
      productName: product?.name ?? variant.sku,
      sku: variant.sku,
      unitPrice: variant.price,
      quantity: it.quantity,
      total: variant.price * it.quantity,
    });
  }

  const subtotal = lines.reduce((s, l) => s + l.total, 0);

  // Coupon
  let discountTotal = 0;
  let couponId: string | null = null;
  if (input.couponCode) {
    const [coupon] = await db
      .select()
      .from(schema.coupons)
      .where(and(eq(schema.coupons.companyId, companyId), eq(schema.coupons.code, input.couponCode.toUpperCase()), isNull(schema.coupons.deletedAt)));
    const now = Date.now();
    if (
      coupon &&
      coupon.isActive &&
      (!coupon.startsAt || coupon.startsAt <= now) &&
      (!coupon.endsAt || coupon.endsAt >= now) &&
      subtotal >= coupon.minOrderTotal &&
      (coupon.maxUses === 0 || coupon.usedCount < coupon.maxUses)
    ) {
      couponId = coupon.id;
      if (coupon.type === 'percent') discountTotal = Math.floor((subtotal * coupon.value) / 100);
      else if (coupon.type === 'fixed') discountTotal = Math.min(coupon.value, subtotal);
    } else {
      throw new BadRequestError('Cupom inválido ou não aplicável');
    }
  }

  // Shipping (flat from method for now)
  let shippingTotal = 0;
  if (input.shippingMethodId) {
    const [method] = await db
      .select()
      .from(schema.shippingMethods)
      .where(and(eq(schema.shippingMethods.companyId, companyId), eq(schema.shippingMethods.id, input.shippingMethodId)));
    if (method && method.type !== 'free') shippingTotal = method.price;
  }

  const grandTotal = subtotal - discountTotal + shippingTotal;

  // Sequential order number
  await db
    .insert(schema.sequences)
    .values({ companyId, name: 'order', currentValue: 1 })
    .onConflictDoUpdate({ target: [schema.sequences.companyId, schema.sequences.name], set: { currentValue: sql`${schema.sequences.currentValue} + 1`, updatedAt: Date.now() } });
  const [seq] = await db
    .select()
    .from(schema.sequences)
    .where(and(eq(schema.sequences.companyId, companyId), eq(schema.sequences.name, 'order')));
  const number = seq.currentValue;

  const orderId = uuidv7();
  await db.insert(schema.orders).values({
    id: orderId,
    companyId,
    customerId: input.customerId,
    number,
    status: 'pending',
    paymentStatus: 'pending',
    subtotal,
    discountTotal,
    shippingTotal,
    grandTotal,
    couponId,
    shippingMethodId: input.shippingMethodId ?? null,
    shippingAddressJson: input.shippingAddress ? JSON.stringify(input.shippingAddress) : null,
    notes: input.notes,
    placedAt: Date.now(),
    createdBy: userId,
  });

  await db.insert(schema.orderItems).values(
    lines.map((l) => ({ id: uuidv7(), companyId, orderId, variantId: l.variantId, productName: l.productName, sku: l.sku, unitPrice: l.unitPrice, quantity: l.quantity, discount: 0, total: l.total })),
  );

  // Reserve stock
  for (const l of lines) {
    const inv = await getInventory(companyId, warehouseId, l.variantId);
    if (inv) await db.update(schema.inventoryItems).set({ reserved: inv.reserved + l.quantity, updatedAt: Date.now() }).where(eq(schema.inventoryItems.id, inv.id));
    await move(companyId, warehouseId, l.variantId, 'reserve', l.quantity, orderId, userId);
  }

  // Coupon redemption
  if (couponId) {
    await db.insert(schema.couponRedemptions).values({ id: uuidv7(), companyId, couponId, orderId, customerId: input.customerId });
    await db.update(schema.coupons).set({ usedCount: sql`${schema.coupons.usedCount} + 1` }).where(eq(schema.coupons.id, couponId));
  }

  await db.insert(schema.orderStatusHistory).values({ id: uuidv7(), companyId, orderId, fromStatus: null, toStatus: 'pending', changedBy: userId });

  return loadOrder(companyId, orderId);
}

export async function loadOrder(companyId: string, id: string) {
  const [order] = await db.select().from(schema.orders).where(and(eq(schema.orders.companyId, companyId), eq(schema.orders.id, id), isNull(schema.orders.deletedAt)));
  if (!order) return null;
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, id));
  const history = await db.select().from(schema.orderStatusHistory).where(eq(schema.orderStatusHistory.orderId, id));
  return { ...order, items, history };
}

/** Apply inventory side-effects for a status transition, then persist status. */
export async function changeStatus(companyId: string, userId: string, id: string, to: string, note?: string) {
  const order = await loadOrder(companyId, id);
  if (!order) throw new NotFoundError('Pedido não encontrado');
  assertTransition(order.status, to);
  const warehouseId = await defaultWarehouse(companyId);
  const from = order.status;

  const wasConsumed = ['processing', 'shipped', 'delivered'].includes(from);

  if (to === 'processing') {
    // convert reservation into definitive out
    for (const it of order.items) {
      const inv = await getInventory(companyId, warehouseId, it.variantId!);
      if (inv) {
        await db
          .update(schema.inventoryItems)
          .set({ quantity: Math.max(0, inv.quantity - it.quantity), reserved: Math.max(0, inv.reserved - it.quantity), updatedAt: Date.now() })
          .where(eq(schema.inventoryItems.id, inv.id));
      }
      await move(companyId, warehouseId, it.variantId!, 'out', it.quantity, id, userId);
    }
  }

  if (to === 'canceled') {
    for (const it of order.items) {
      const inv = await getInventory(companyId, warehouseId, it.variantId!);
      if (inv) {
        if (wasConsumed) {
          await db.update(schema.inventoryItems).set({ quantity: inv.quantity + it.quantity, updatedAt: Date.now() }).where(eq(schema.inventoryItems.id, inv.id));
          await move(companyId, warehouseId, it.variantId!, 'in', it.quantity, id, userId);
        } else {
          await db.update(schema.inventoryItems).set({ reserved: Math.max(0, inv.reserved - it.quantity), updatedAt: Date.now() }).where(eq(schema.inventoryItems.id, inv.id));
          await move(companyId, warehouseId, it.variantId!, 'release', it.quantity, id, userId);
        }
      }
    }
    // revert coupon usage
    if (order.couponId) await db.update(schema.coupons).set({ usedCount: sql`MAX(0, ${schema.coupons.usedCount} - 1)` }).where(eq(schema.coupons.id, order.couponId));
  }

  const paymentStatus = to === 'paid' ? 'paid' : to === 'refunded' ? 'refunded' : order.paymentStatus;
  await db
    .update(schema.orders)
    .set({ status: to, paymentStatus, canceledAt: to === 'canceled' ? Date.now() : order.canceledAt })
    .where(eq(schema.orders.id, id));
  await db.insert(schema.orderStatusHistory).values({ id: uuidv7(), companyId, orderId: id, fromStatus: from, toStatus: to, note, changedBy: userId });

  return loadOrder(companyId, id);
}
