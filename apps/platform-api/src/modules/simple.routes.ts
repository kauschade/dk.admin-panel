import { Elysia } from 'elysia';
import {
  brandCreateSchema,
  brandUpdateSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  customerCreateSchema,
  customerUpdateSchema,
  couponCreateSchema,
  couponUpdateSchema,
  carrierCreateSchema,
  warehouseCreateSchema,
  shippingMethodCreateSchema,
} from '@dk/contracts';
import { crudRoutes, slugify } from '../shared/crud';
import { schema } from '../db/client';

/** All straightforward tenant-scoped CRUD resources, generated from the factory. */
export const simpleRoutes = new Elysia({ name: 'simple-routes' })
  .use(
    crudRoutes({
      path: '/brands',
      resource: 'brand',
      table: schema.brands,
      createSchema: brandCreateSchema,
      updateSchema: brandUpdateSchema,
      searchColumns: [schema.brands.name],
      mapCreate: (input, _ctx, companyId) => ({ ...input, slug: input.slug || slugify(input.name), companyId }),
    }),
  )
  .use(
    crudRoutes({
      path: '/categories',
      resource: 'category',
      table: schema.categories,
      createSchema: categoryCreateSchema,
      updateSchema: categoryUpdateSchema,
      searchColumns: [schema.categories.name],
      mapCreate: (input, _ctx, companyId) => ({ ...input, slug: input.slug || slugify(input.name), companyId }),
    }),
  )
  .use(
    crudRoutes({
      path: '/customers',
      resource: 'customer',
      table: schema.customers,
      createSchema: customerCreateSchema,
      updateSchema: customerUpdateSchema,
      searchColumns: [schema.customers.name, schema.customers.email, schema.customers.document],
    }),
  )
  .use(
    crudRoutes({
      path: '/coupons',
      resource: 'coupon',
      table: schema.coupons,
      createSchema: couponCreateSchema,
      updateSchema: couponUpdateSchema,
      searchColumns: [schema.coupons.code],
    }),
  )
  .use(
    crudRoutes({
      path: '/carriers',
      resource: 'carrier',
      table: schema.carriers,
      createSchema: carrierCreateSchema,
      updateSchema: carrierCreateSchema.partial(),
      searchColumns: [schema.carriers.name],
    }),
  )
  .use(
    crudRoutes({
      path: '/warehouses',
      resource: 'warehouse',
      table: schema.warehouses,
      createSchema: warehouseCreateSchema,
      updateSchema: warehouseCreateSchema.partial(),
      searchColumns: [schema.warehouses.name, schema.warehouses.code],
    }),
  )
  .use(
    crudRoutes({
      path: '/shipping-methods',
      resource: 'shipping',
      table: schema.shippingMethods,
      createSchema: shippingMethodCreateSchema,
      updateSchema: shippingMethodCreateSchema.partial(),
      searchColumns: [schema.shippingMethods.name],
    }),
  );
