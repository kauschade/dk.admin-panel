import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { idColumn, timestamps, softDelete, auditColumns } from '@dk/db-core';

/* ============================ Tenant & Access ============================ */

export const companies = sqliteTable(
  'companies',
  {
    id: idColumn(),
    legalName: text('legal_name').notNull(),
    tradeName: text('trade_name').notNull(),
    cnpj: text('cnpj').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    status: text('status').notNull().default('active'), // active|suspended|blocked
    logoFileId: text('logo_file_id'),
    defaultCurrency: text('default_currency').notNull().default('BRL'),
    timezone: text('timezone').notNull().default('America/Sao_Paulo'),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ cnpjUq: uniqueIndex('companies_cnpj_uq').on(t.cnpj) }),
);

export const companyAddresses = sqliteTable(
  'company_addresses',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    type: text('type').notNull().default('fiscal'),
    zip: text('zip'),
    street: text('street'),
    number: text('number'),
    complement: text('complement'),
    district: text('district'),
    city: text('city'),
    state: text('state'),
    country: text('country').default('BR'),
    isDefault: integer('is_default').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ companyIdx: index('company_addr_company_idx').on(t.companyId) }),
);

export const users = sqliteTable(
  'users',
  {
    id: idColumn(),
    companyId: text('company_id'), // null for platform admins
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash'),
    phone: text('phone'),
    avatarFileId: text('avatar_file_id'),
    status: text('status').notNull().default('active'), // active|inactive|invited|blocked
    isPlatformAdmin: integer('is_platform_admin').notNull().default(0),
    mfaEnabled: integer('mfa_enabled').notNull().default(0),
    mfaSecret: text('mfa_secret'),
    tokenVersion: integer('token_version').notNull().default(0),
    lastLoginAt: integer('last_login_at'),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ emailUq: uniqueIndex('users_company_email_uq').on(t.companyId, t.email) }),
);

export const roles = sqliteTable(
  'roles',
  {
    id: idColumn(),
    companyId: text('company_id'), // null = system/global role
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    isSystem: integer('is_system').notNull().default(0),
    scope: text('scope').notNull().default('company'), // platform|company
    ...timestamps,
  },
  (t) => ({ slugIdx: index('roles_company_slug_idx').on(t.companyId, t.slug) }),
);

export const permissions = sqliteTable('permissions', {
  id: idColumn(),
  key: text('key').notNull().unique(),
  resource: text('resource').notNull(),
  action: text('action').notNull(),
  description: text('description'),
});

export const rolePermissions = sqliteTable(
  'role_permissions',
  {
    roleId: text('role_id').notNull(),
    permissionKey: text('permission_key').notNull(),
  },
  (t) => ({ pk: uniqueIndex('role_perm_pk').on(t.roleId, t.permissionKey) }),
);

export const userRoles = sqliteTable(
  'user_roles',
  {
    userId: text('user_id').notNull(),
    roleId: text('role_id').notNull(),
    companyId: text('company_id'),
  },
  (t) => ({ pk: uniqueIndex('user_role_pk').on(t.userId, t.roleId) }),
);

export const userInvitations = sqliteTable(
  'user_invitations',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    email: text('email').notNull(),
    tokenHash: text('token_hash').notNull(),
    invitedBy: text('invited_by'),
    expiresAt: integer('expires_at').notNull(),
    acceptedAt: integer('accepted_at'),
    ...timestamps,
  },
  (t) => ({ companyIdx: index('invites_company_idx').on(t.companyId) }),
);

export const passwordResets = sqliteTable('password_resets', {
  id: idColumn(),
  userId: text('user_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: integer('expires_at').notNull(),
  usedAt: integer('used_at'),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const settings = sqliteTable(
  'settings',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    namespace: text('namespace').notNull(),
    key: text('key').notNull(),
    value: text('value'),
    updatedBy: text('updated_by'),
    ...timestamps,
  },
  (t) => ({ uq: uniqueIndex('settings_uq').on(t.companyId, t.namespace, t.key) }),
);

/* ============================ Catalog ============================ */

export const categories = sqliteTable(
  'categories',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    parentId: text('parent_id'),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    imageFileId: text('image_file_id'),
    position: integer('position').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('categories_company_idx').on(t.companyId) }),
);

export const brands = sqliteTable(
  'brands',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    logoFileId: text('logo_file_id'),
    isActive: integer('is_active').notNull().default(1),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('brands_company_idx').on(t.companyId) }),
);

export const products = sqliteTable(
  'products',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    brandId: text('brand_id'),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    sku: text('sku').notNull(),
    description: text('description'),
    shortDescription: text('short_description'),
    status: text('status').notNull().default('draft'), // draft|active|archived
    type: text('type').notNull().default('simple'), // simple|variable
    price: integer('price').notNull().default(0),
    compareAtPrice: integer('compare_at_price'),
    costPrice: integer('cost_price'),
    weightG: integer('weight_g').notNull().default(0),
    widthMm: integer('width_mm').notNull().default(0),
    heightMm: integer('height_mm').notNull().default(0),
    lengthMm: integer('length_mm').notNull().default(0),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => ({
    companyIdx: index('products_company_idx').on(t.companyId),
    skuUq: uniqueIndex('products_company_sku_uq').on(t.companyId, t.sku),
  }),
);

export const productCategories = sqliteTable(
  'product_categories',
  {
    productId: text('product_id').notNull(),
    categoryId: text('category_id').notNull(),
    companyId: text('company_id').notNull(),
  },
  (t) => ({ pk: uniqueIndex('product_category_pk').on(t.productId, t.categoryId) }),
);

export const productVariants = sqliteTable(
  'product_variants',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    productId: text('product_id').notNull(),
    sku: text('sku').notNull(),
    barcode: text('barcode'),
    price: integer('price').notNull().default(0),
    compareAtPrice: integer('compare_at_price'),
    costPrice: integer('cost_price'),
    weightG: integer('weight_g').notNull().default(0),
    attributesJson: text('attributes_json'),
    isActive: integer('is_active').notNull().default(1),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({
    productIdx: index('variants_product_idx').on(t.productId),
    skuUq: uniqueIndex('variants_company_sku_uq').on(t.companyId, t.sku),
  }),
);

export const productImages = sqliteTable(
  'product_images',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    productId: text('product_id').notNull(),
    variantId: text('variant_id'),
    fileId: text('file_id').notNull(),
    alt: text('alt'),
    position: integer('position').notNull().default(0),
    isCover: integer('is_cover').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ productIdx: index('images_product_idx').on(t.productId) }),
);

/* ============================ Inventory ============================ */

export const warehouses = sqliteTable(
  'warehouses',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    name: text('name').notNull(),
    code: text('code').notNull(),
    isDefault: integer('is_default').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('warehouses_company_idx').on(t.companyId) }),
);

export const inventoryItems = sqliteTable(
  'inventory_items',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    warehouseId: text('warehouse_id').notNull(),
    variantId: text('variant_id').notNull(),
    quantity: integer('quantity').notNull().default(0),
    reserved: integer('reserved').notNull().default(0),
    minStock: integer('min_stock').notNull().default(0),
    updatedAt: integer('updated_at').notNull().$defaultFn(() => Date.now()),
  },
  (t) => ({ uq: uniqueIndex('inventory_uq').on(t.companyId, t.warehouseId, t.variantId) }),
);

export const inventoryMovements = sqliteTable(
  'inventory_movements',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    warehouseId: text('warehouse_id').notNull(),
    variantId: text('variant_id').notNull(),
    type: text('type').notNull(), // in|out|adjust|reserve|release
    quantity: integer('quantity').notNull(),
    reason: text('reason'),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    createdBy: text('created_by'),
    createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
  },
  (t) => ({ companyIdx: index('movements_company_idx').on(t.companyId, t.variantId) }),
);

/* ============================ Customers ============================ */

export const customers = sqliteTable(
  'customers',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    type: text('type').notNull().default('person'),
    name: text('name').notNull(),
    document: text('document'),
    email: text('email'),
    phone: text('phone'),
    status: text('status').notNull().default('active'),
    notes: text('notes'),
    acceptsMarketing: integer('accepts_marketing').notNull().default(0),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('customers_company_idx').on(t.companyId) }),
);

export const customerAddresses = sqliteTable(
  'customer_addresses',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    customerId: text('customer_id').notNull(),
    label: text('label'),
    zip: text('zip'),
    street: text('street'),
    number: text('number'),
    complement: text('complement'),
    district: text('district'),
    city: text('city'),
    state: text('state'),
    country: text('country').default('BR'),
    isDefault: integer('is_default').notNull().default(0),
    ...timestamps,
  },
  (t) => ({ customerIdx: index('cust_addr_customer_idx').on(t.customerId) }),
);

/* ============================ Coupons ============================ */

export const coupons = sqliteTable(
  'coupons',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    code: text('code').notNull(),
    type: text('type').notNull(), // percent|fixed|free_shipping
    value: integer('value').notNull().default(0),
    minOrderTotal: integer('min_order_total').notNull().default(0),
    maxUses: integer('max_uses').notNull().default(0),
    usedCount: integer('used_count').notNull().default(0),
    maxUsesPerCustomer: integer('max_uses_per_customer').notNull().default(0),
    startsAt: integer('starts_at'),
    endsAt: integer('ends_at'),
    isActive: integer('is_active').notNull().default(1),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ codeUq: uniqueIndex('coupons_company_code_uq').on(t.companyId, t.code) }),
);

export const couponRedemptions = sqliteTable('coupon_redemptions', {
  id: idColumn(),
  companyId: text('company_id').notNull(),
  couponId: text('coupon_id').notNull(),
  orderId: text('order_id'),
  customerId: text('customer_id'),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

/* ============================ Shipping ============================ */

export const carriers = sqliteTable(
  'carriers',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    name: text('name').notNull(),
    document: text('document'),
    contact: text('contact'),
    integrationKey: text('integration_key'),
    isActive: integer('is_active').notNull().default(1),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('carriers_company_idx').on(t.companyId) }),
);

export const shippingMethods = sqliteTable(
  'shipping_methods',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    carrierId: text('carrier_id'),
    name: text('name').notNull(),
    type: text('type').notNull(), // flat|weight|region|free|calculated
    price: integer('price').notNull().default(0),
    estimatedDays: integer('estimated_days').notNull().default(0),
    configJson: text('config_json'),
    isActive: integer('is_active').notNull().default(1),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('shipping_company_idx').on(t.companyId) }),
);

export const shippingZones = sqliteTable('shipping_zones', {
  id: idColumn(),
  companyId: text('company_id').notNull(),
  shippingMethodId: text('shipping_method_id').notNull(),
  region: text('region'),
  zipFrom: text('zip_from'),
  zipTo: text('zip_to'),
  price: integer('price').notNull().default(0),
  estimatedDays: integer('estimated_days').notNull().default(0),
});

/* ============================ Orders ============================ */

export const orders = sqliteTable(
  'orders',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    customerId: text('customer_id').notNull(),
    number: integer('number').notNull(),
    status: text('status').notNull().default('pending'),
    paymentStatus: text('payment_status').notNull().default('pending'),
    subtotal: integer('subtotal').notNull().default(0),
    discountTotal: integer('discount_total').notNull().default(0),
    shippingTotal: integer('shipping_total').notNull().default(0),
    grandTotal: integer('grand_total').notNull().default(0),
    couponId: text('coupon_id'),
    shippingMethodId: text('shipping_method_id'),
    shippingAddressJson: text('shipping_address_json'),
    billingAddressJson: text('billing_address_json'),
    notes: text('notes'),
    placedAt: integer('placed_at'),
    canceledAt: integer('canceled_at'),
    idempotencyKey: text('idempotency_key'),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => ({
    companyIdx: index('orders_company_idx').on(t.companyId),
    numberUq: uniqueIndex('orders_company_number_uq').on(t.companyId, t.number),
  }),
);

export const orderItems = sqliteTable('order_items', {
  id: idColumn(),
  companyId: text('company_id').notNull(),
  orderId: text('order_id').notNull(),
  variantId: text('variant_id'),
  productName: text('product_name').notNull(),
  sku: text('sku'),
  unitPrice: integer('unit_price').notNull().default(0),
  quantity: integer('quantity').notNull().default(1),
  discount: integer('discount').notNull().default(0),
  total: integer('total').notNull().default(0),
});

export const orderStatusHistory = sqliteTable('order_status_history', {
  id: idColumn(),
  companyId: text('company_id').notNull(),
  orderId: text('order_id').notNull(),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  note: text('note'),
  changedBy: text('changed_by'),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const shipments = sqliteTable('shipments', {
  id: idColumn(),
  companyId: text('company_id').notNull(),
  orderId: text('order_id').notNull(),
  carrierId: text('carrier_id'),
  trackingCode: text('tracking_code'),
  status: text('status').notNull().default('pending'),
  shippedAt: integer('shipped_at'),
  deliveredAt: integer('delivered_at'),
  cost: integer('cost').notNull().default(0),
  ...timestamps,
});

/* ============================ Integrations & Files ============================ */

export const integrations = sqliteTable(
  'integrations',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    type: text('type').notNull(),
    provider: text('provider').notNull(),
    name: text('name').notNull(),
    credentialsJson: text('credentials_json'), // encrypted at rest
    configJson: text('config_json'),
    isActive: integer('is_active').notNull().default(1),
    lastSyncAt: integer('last_sync_at'),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('integrations_company_idx').on(t.companyId) }),
);

export const apiKeys = sqliteTable('api_keys', {
  id: idColumn(),
  companyId: text('company_id').notNull(),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull(),
  prefix: text('prefix').notNull(),
  scopesJson: text('scopes_json'),
  lastUsedAt: integer('last_used_at'),
  expiresAt: integer('expires_at'),
  revokedAt: integer('revoked_at'),
  ...timestamps,
});

export const webhooks = sqliteTable('webhooks', {
  id: idColumn(),
  companyId: text('company_id').notNull(),
  event: text('event').notNull(),
  url: text('url').notNull(),
  secret: text('secret'),
  isActive: integer('is_active').notNull().default(1),
  lastStatus: text('last_status'),
  ...timestamps,
});

export const files = sqliteTable(
  'files',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    originalName: text('original_name').notNull(),
    storedName: text('stored_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    checksum: text('checksum'),
    storage: text('storage').notNull().default('local'),
    path: text('path').notNull(),
    uploadedBy: text('uploaded_by'),
    ...timestamps,
    ...softDelete,
  },
  (t) => ({ companyIdx: index('files_company_idx').on(t.companyId) }),
);

/* ============================ Observability ============================ */

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: idColumn(),
    companyId: text('company_id'),
    actorId: text('actor_id'),
    actorType: text('actor_type').notNull().default('user'),
    action: text('action').notNull(),
    resource: text('resource').notNull(),
    resourceId: text('resource_id'),
    beforeJson: text('before_json'),
    afterJson: text('after_json'),
    ip: text('ip'),
    traceId: text('trace_id'),
    createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
  },
  (t) => ({ companyIdx: index('audit_company_idx').on(t.companyId) }),
);

export const activityLogs = sqliteTable('activity_logs', {
  id: idColumn(),
  companyId: text('company_id'),
  level: text('level').notNull().default('info'),
  message: text('message').notNull(),
  contextJson: text('context_json'),
  traceId: text('trace_id'),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const outboxEvents = sqliteTable('outbox_events', {
  id: idColumn(),
  companyId: text('company_id'),
  aggregateType: text('aggregate_type').notNull(),
  aggregateId: text('aggregate_id').notNull(),
  eventType: text('event_type').notNull(),
  payloadJson: text('payload_json'),
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  publishedAt: integer('published_at'),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const idempotencyKeys = sqliteTable('idempotency_keys', {
  key: text('key').primaryKey(),
  companyId: text('company_id'),
  endpoint: text('endpoint'),
  requestHash: text('request_hash'),
  responseJson: text('response_json'),
  statusCode: integer('status_code'),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
  expiresAt: integer('expires_at').notNull(),
});

export const notifications = sqliteTable(
  'notifications',
  {
    id: idColumn(),
    companyId: text('company_id').notNull(),
    userId: text('user_id').notNull(),
    type: text('type').notNull().default('info'),
    title: text('title').notNull(),
    body: text('body'),
    readAt: integer('read_at'),
    createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
  },
  (t) => ({ userIdx: index('notifications_user_idx').on(t.userId) }),
);

export const sequences = sqliteTable(
  'sequences',
  {
    companyId: text('company_id').notNull(),
    name: text('name').notNull(),
    currentValue: integer('current_value').notNull().default(0),
    updatedAt: integer('updated_at').notNull().$defaultFn(() => Date.now()),
  },
  (t) => ({ pk: uniqueIndex('sequences_pk').on(t.companyId, t.name) }),
);
