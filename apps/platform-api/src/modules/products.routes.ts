import { Elysia } from 'elysia';
import { and, eq, isNull, like, or, sql, desc } from 'drizzle-orm';
import { authorize, type AuthContext } from '@dk/service-kit';
import { productCreateSchema, productUpdateSchema, paginationSchema } from '@dk/contracts';
import { uuidv7 } from '@dk/auth';
import { NotFoundError, ConflictError } from '@dk/errors';
import { db, schema } from '../db/client';
import { parse } from '../shared/validate';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';
import { slugify } from '../shared/crud';

async function loadProduct(companyId: string, id: string) {
  const [product] = await db
    .select()
    .from(schema.products)
    .where(and(eq(schema.products.companyId, companyId), eq(schema.products.id, id), isNull(schema.products.deletedAt)));
  if (!product) return null;
  const variants = await db
    .select()
    .from(schema.productVariants)
    .where(and(eq(schema.productVariants.productId, id), isNull(schema.productVariants.deletedAt)));
  const cats = await db.select().from(schema.productCategories).where(eq(schema.productCategories.productId, id));
  const images = await db.select().from(schema.productImages).where(eq(schema.productImages.productId, id));
  return {
    ...product,
    variants: variants.map((v) => ({ ...v, attributes: v.attributesJson ? JSON.parse(v.attributesJson) : {} })),
    categoryIds: cats.map((c) => c.categoryId),
    images,
  };
}

export const productsRoutes = new Elysia({ name: 'products-routes' })
  .get('/products', async ({ auth, query, headers }) => {
    const ctx = authorize(auth as AuthContext, 'product:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const p = parse(paginationSchema, query);
    let where = and(eq(schema.products.companyId, companyId), isNull(schema.products.deletedAt))!;
    if (p.search) {
      const term = `%${p.search}%`;
      where = and(where, or(like(schema.products.name, term), like(schema.products.sku, term)))!;
    }
    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(schema.products).where(where);
    const rows = await db
      .select()
      .from(schema.products)
      .where(where)
      .orderBy(desc(schema.products.createdAt))
      .limit(p.limit)
      .offset((p.page - 1) * p.limit);
    return { data: rows, meta: { page: p.page, limit: p.limit, total: Number(count), totalPages: Math.ceil(Number(count) / p.limit) } };
  })

  .get('/products/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'product:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const product = await loadProduct(companyId, params.id);
    if (!product) throw new NotFoundError('Produto não encontrado');
    return { data: product };
  })

  .post('/products', async ({ auth, body, headers, set }) => {
    const ctx = authorize(auth as AuthContext, 'product:create');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const input = parse(productCreateSchema, body);

    const [dupe] = await db.select().from(schema.products).where(and(eq(schema.products.companyId, companyId), eq(schema.products.sku, input.sku)));
    if (dupe) throw new ConflictError('SKU já existe');

    const id = uuidv7();
    await db.insert(schema.products).values({
      id,
      companyId,
      brandId: input.brandId ?? null,
      name: input.name,
      slug: input.slug || slugify(input.name),
      sku: input.sku,
      description: input.description,
      shortDescription: input.shortDescription,
      status: input.status,
      type: input.type,
      price: input.price,
      compareAtPrice: input.compareAtPrice,
      costPrice: input.costPrice,
      weightG: input.weightG,
      widthMm: input.widthMm,
      heightMm: input.heightMm,
      lengthMm: input.lengthMm,
      seoTitle: input.seoTitle,
      seoDescription: input.seoDescription,
      createdBy: ctx.userId,
    });

    // Categories
    if (input.categoryIds.length) {
      await db.insert(schema.productCategories).values(input.categoryIds.map((categoryId) => ({ productId: id, categoryId, companyId })));
    }

    // Variants: create provided ones, or a default variant for simple products so inventory works.
    const variants = input.variants.length
      ? input.variants
      : [{ sku: input.sku, price: input.price, compareAtPrice: input.compareAtPrice, costPrice: input.costPrice, weightG: input.weightG, attributes: {}, isActive: true }];
    await db.insert(schema.productVariants).values(
      variants.map((v) => ({
        id: uuidv7(),
        companyId,
        productId: id,
        sku: v.sku,
        barcode: (v as any).barcode ?? null,
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        costPrice: v.costPrice,
        weightG: v.weightG ?? 0,
        attributesJson: JSON.stringify(v.attributes ?? {}),
        isActive: v.isActive ? 1 : 0,
      })),
    );

    await audit(ctx, { action: 'create', resource: 'product', resourceId: id, after: { name: input.name, sku: input.sku } });
    set.status = 201;
    return { data: await loadProduct(companyId, id) };
  })

  .patch('/products/:id', async ({ auth, params, body, headers }) => {
    const ctx = authorize(auth as AuthContext, 'product:update');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const current = await loadProduct(companyId, params.id);
    if (!current) throw new NotFoundError('Produto não encontrado');
    const input = parse(productUpdateSchema, body);

    const { categoryIds, variants, ...productPatch } = input;
    if (Object.keys(productPatch).length) {
      await db.update(schema.products).set({ ...productPatch, updatedBy: ctx.userId }).where(eq(schema.products.id, params.id));
    }
    if (categoryIds) {
      await db.delete(schema.productCategories).where(eq(schema.productCategories.productId, params.id));
      if (categoryIds.length) await db.insert(schema.productCategories).values(categoryIds.map((categoryId) => ({ productId: params.id, categoryId, companyId })));
    }
    await audit(ctx, { action: 'update', resource: 'product', resourceId: params.id, before: { name: current.name }, after: productPatch });
    return { data: await loadProduct(companyId, params.id) };
  })

  .delete('/products/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'product:delete');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const current = await loadProduct(companyId, params.id);
    if (!current) throw new NotFoundError('Produto não encontrado');
    await db.update(schema.products).set({ deletedAt: Date.now() }).where(and(eq(schema.products.companyId, companyId), eq(schema.products.id, params.id)));
    await audit(ctx, { action: 'delete', resource: 'product', resourceId: params.id, before: { name: current.name } });
    return { data: { id: params.id, deleted: true } };
  });
