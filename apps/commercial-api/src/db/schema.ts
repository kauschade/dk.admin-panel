import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { idColumn, timestamps } from '@dk/db-core';

export const plans = sqliteTable('plans', {
  id: idColumn(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  maxUsers: integer('max_users').notNull().default(5),
  maxProducts: integer('max_products').notNull().default(1000),
  maxStorageMb: integer('max_storage_mb').notNull().default(1024),
  description: text('description'),
  isActive: integer('is_active').notNull().default(1),
  ...timestamps,
});

export const features = sqliteTable('features', {
  id: idColumn(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  ...timestamps,
});

export const planFeatures = sqliteTable(
  'plan_features',
  {
    id: idColumn(),
    planId: text('plan_id').notNull(),
    featureId: text('feature_id').notNull(),
    enabled: integer('enabled').notNull().default(1),
    ...timestamps,
  },
  (t) => ({ uniq: uniqueIndex('plan_features_uq').on(t.planId, t.featureId) }),
);

export const licenses = sqliteTable(
  'licenses',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    planId: text('plan_id').notNull(),
    status: text('status').notNull().default('active'), // active|suspended|blocked|expired
    seats: integer('seats').notNull().default(5),
    startsAt: integer('starts_at').notNull().$defaultFn(() => Date.now()),
    expiresAt: integer('expires_at'),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => ({ companyIdx: index('licenses_company_idx').on(t.companyId) }),
);

export const companyStatus = sqliteTable('company_status', {
  companyId: text('company_id').primaryKey(),
  isActive: integer('is_active').notNull().default(1),
  reason: text('reason'),
  updatedAt: integer('updated_at').notNull().$defaultFn(() => Date.now()),
});

export const companyFeatureOverrides = sqliteTable(
  'company_feature_overrides',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    featureId: text('feature_id').notNull(),
    enabled: integer('enabled').notNull().default(1),
    reason: text('reason'),
    ...timestamps,
  },
  (t) => ({ uniq: uniqueIndex('company_feature_uq').on(t.companyId, t.featureId) }),
);

export const cnpjCache = sqliteTable('cnpj_cache', {
  cnpj: text('cnpj').primaryKey(),
  valid: integer('valid').notNull(),
  status: text('status'),
  raw: text('raw'),
  checkedAt: integer('checked_at').notNull().$defaultFn(() => Date.now()),
  expiresAt: integer('expires_at').notNull(),
});
