import { z } from 'zod';
import { emailSchema, moneySchema, slugSchema, cnpjSchema } from './common';

const name = (min = 2, max = 160) => z.string().trim().min(min).max(max);
const optText = (max = 2000) => z.string().trim().max(max).optional().or(z.literal('')).transform((v) => v || undefined);

/* ------------------------------ Company ------------------------------ */
export const companyCreateSchema = z.object({
  legalName: name(),
  tradeName: name(),
  cnpj: cnpjSchema,
  email: emailSchema,
  phone: z.string().trim().max(20).optional(),
  timezone: z.string().default('America/Sao_Paulo'),
  defaultCurrency: z.string().length(3).default('BRL'),
});
export const companyUpdateSchema = companyCreateSchema.partial().omit({ cnpj: true });

export const addressSchema = z.object({
  type: z.enum(['fiscal', 'shipping', 'billing']).default('fiscal'),
  zip: z.string().trim().max(9),
  street: name(1, 200),
  number: z.string().trim().max(20),
  complement: z.string().trim().max(120).optional(),
  district: z.string().trim().max(120),
  city: name(1, 120),
  state: z.string().trim().length(2),
  country: z.string().trim().default('BR'),
  isDefault: z.boolean().default(false),
});

/* ------------------------------ User ------------------------------ */
export const userCreateSchema = z.object({
  name: name(),
  email: emailSchema,
  phone: z.string().trim().max(20).optional(),
  roleIds: z.array(z.string()).min(1),
  sendInvite: z.boolean().default(true),
});
export const userUpdateSchema = z.object({
  name: name().optional(),
  phone: z.string().trim().max(20).optional(),
  status: z.enum(['active', 'inactive', 'blocked']).optional(),
  roleIds: z.array(z.string()).optional(),
});

/* ------------------------------ Role ------------------------------ */
export const roleCreateSchema = z.object({
  name: name(),
  description: optText(500),
  permissions: z.array(z.string()).default([]),
});
export const roleUpdateSchema = roleCreateSchema.partial();

/* ------------------------------ Customer ------------------------------ */
export const customerCreateSchema = z.object({
  type: z.enum(['person', 'company']).default('person'),
  name: name(),
  document: z.string().trim().max(20).optional(),
  email: emailSchema.optional(),
  phone: z.string().trim().max(20).optional(),
  notes: optText(),
  acceptsMarketing: z.boolean().default(false),
});
export const customerUpdateSchema = customerCreateSchema.partial();

/* ------------------------------ Category / Brand ------------------------------ */
export const categoryCreateSchema = z.object({
  name: name(),
  slug: slugSchema.optional(),
  parentId: z.string().nullable().optional(),
  description: optText(),
  imageFileId: z.string().nullable().optional(),
  position: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
});
export const categoryUpdateSchema = categoryCreateSchema.partial();

export const brandCreateSchema = z.object({
  name: name(),
  slug: slugSchema.optional(),
  logoFileId: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
});
export const brandUpdateSchema = brandCreateSchema.partial();

/* ------------------------------ Product ------------------------------ */
export const productVariantSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(1).max(80),
  barcode: z.string().trim().max(80).optional(),
  price: moneySchema,
  compareAtPrice: moneySchema.optional(),
  costPrice: moneySchema.optional(),
  weightG: z.coerce.number().int().min(0).default(0),
  attributes: z.record(z.string()).default({}),
  isActive: z.boolean().default(true),
});

export const productCreateSchema = z.object({
  name: name(),
  slug: slugSchema.optional(),
  sku: z.string().trim().min(1).max(80),
  brandId: z.string().nullable().optional(),
  categoryIds: z.array(z.string()).default([]),
  description: optText(10000),
  shortDescription: optText(500),
  type: z.enum(['simple', 'variable']).default('simple'),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  price: moneySchema,
  compareAtPrice: moneySchema.optional(),
  costPrice: moneySchema.optional(),
  weightG: z.coerce.number().int().min(0).default(0),
  widthMm: z.coerce.number().int().min(0).default(0),
  heightMm: z.coerce.number().int().min(0).default(0),
  lengthMm: z.coerce.number().int().min(0).default(0),
  seoTitle: z.string().trim().max(160).optional(),
  seoDescription: z.string().trim().max(320).optional(),
  variants: z.array(productVariantSchema).default([]),
});
export const productUpdateSchema = productCreateSchema.partial().omit({ sku: true });

/* ------------------------------ Inventory ------------------------------ */
export const warehouseCreateSchema = z.object({
  name: name(),
  code: z.string().trim().min(1).max(40),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export const inventoryAdjustSchema = z.object({
  warehouseId: z.string(),
  variantId: z.string(),
  type: z.enum(['in', 'out', 'adjust']),
  quantity: z.coerce.number().int().positive(),
  reason: z.string().trim().max(300).optional(),
});

/* ------------------------------ Coupon ------------------------------ */
export const couponCreateSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(40),
  type: z.enum(['percent', 'fixed', 'free_shipping']),
  value: z.coerce.number().int().min(0).default(0),
  minOrderTotal: moneySchema.default(0),
  maxUses: z.coerce.number().int().min(0).default(0),
  maxUsesPerCustomer: z.coerce.number().int().min(0).default(0),
  startsAt: z.coerce.number().int().nullable().optional(),
  endsAt: z.coerce.number().int().nullable().optional(),
  isActive: z.boolean().default(true),
});
export const couponUpdateSchema = couponCreateSchema.partial();

/* ------------------------------ Order ------------------------------ */
export const orderItemInputSchema = z.object({
  variantId: z.string(),
  quantity: z.coerce.number().int().positive(),
});
export const orderCreateSchema = z.object({
  customerId: z.string(),
  items: z.array(orderItemInputSchema).min(1),
  couponCode: z.string().trim().optional(),
  shippingMethodId: z.string().optional(),
  shippingAddress: addressSchema.partial().optional(),
  notes: optText(),
});
export const orderStatusSchema = z.object({
  status: z.enum(['pending', 'paid', 'processing', 'shipped', 'delivered', 'canceled', 'refunded']),
  note: z.string().trim().max(500).optional(),
});

/* ------------------------------ Carrier / Shipping ------------------------------ */
export const carrierCreateSchema = z.object({
  name: name(),
  document: z.string().trim().max(20).optional(),
  contact: z.string().trim().max(120).optional(),
  isActive: z.boolean().default(true),
});
export const shippingMethodCreateSchema = z.object({
  carrierId: z.string().nullable().optional(),
  name: name(),
  type: z.enum(['flat', 'weight', 'region', 'free', 'calculated']),
  price: moneySchema.default(0),
  estimatedDays: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

/* ------------------------------ Settings ------------------------------ */
export const settingUpdateSchema = z.object({
  namespace: z.string().trim().min(1).max(60),
  key: z.string().trim().min(1).max(120),
  value: z.string().max(10000),
});
