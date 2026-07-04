import { eq, and, isNull } from 'drizzle-orm';
import { db, schema } from './client';
import {
  PERMISSIONS,
  SYSTEM_ROLES,
  permissionParts,
  DEMO_COMPANY_ID,
  DEMO_ADMIN_EMAIL,
  DEMO_ADMIN_PASSWORD,
  PLATFORM_ADMIN_EMAIL,
  PLATFORM_ADMIN_PASSWORD,
} from '@dk/contracts';
import { uuidv7, hashPassword } from '@dk/auth';

async function ensureRolePerms(roleId: string, perms: string[]) {
  await db.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, roleId));
  if (perms.length) await db.insert(schema.rolePermissions).values(perms.map((permissionKey) => ({ roleId, permissionKey })));
}

async function seed() {
  console.log('Seeding platform-api...');

  // 1. Permissions catalog
  for (const key of PERMISSIONS) {
    const { resource, action } = permissionParts(key);
    const [existing] = await db.select().from(schema.permissions).where(eq(schema.permissions.key, key));
    if (!existing) await db.insert(schema.permissions).values({ id: uuidv7(), key, resource, action });
  }

  // 2. System roles (companyId null)
  const roleIdBySlug = new Map<string, string>();
  for (const role of SYSTEM_ROLES) {
    const [existing] = await db.select().from(schema.roles).where(and(eq(schema.roles.slug, role.slug), isNull(schema.roles.companyId)));
    let id = existing?.id;
    if (!id) {
      id = uuidv7();
      await db.insert(schema.roles).values({ id, companyId: null, name: role.name, slug: role.slug, description: role.description, isSystem: 1, scope: role.scope });
    }
    roleIdBySlug.set(role.slug, id);
    await ensureRolePerms(id, role.permissions as string[]);
  }

  // 3. Platform admin user
  const [existingSuper] = await db.select().from(schema.users).where(and(isNull(schema.users.companyId), eq(schema.users.email, PLATFORM_ADMIN_EMAIL)));
  let superId = existingSuper?.id;
  if (!superId) {
    superId = uuidv7();
    await db.insert(schema.users).values({
      id: superId,
      companyId: null,
      name: 'Super Admin',
      email: PLATFORM_ADMIN_EMAIL,
      passwordHash: await hashPassword(PLATFORM_ADMIN_PASSWORD),
      status: 'active',
      isPlatformAdmin: 1,
    });
    await db.insert(schema.userRoles).values({ userId: superId, roleId: roleIdBySlug.get('platform-admin')!, companyId: null });
  }

  // 4. Demo company
  const [existingCompany] = await db.select().from(schema.companies).where(eq(schema.companies.id, DEMO_COMPANY_ID));
  if (!existingCompany) {
    await db.insert(schema.companies).values({
      id: DEMO_COMPANY_ID,
      legalName: 'Demo Comércio LTDA',
      tradeName: 'Loja Demo',
      cnpj: '11222333000181',
      email: 'contato@demo.com',
      status: 'active',
      defaultCurrency: 'BRL',
      timezone: 'America/Sao_Paulo',
    });
  }

  // 5. Demo company-admin role (tenant-scoped, cloned from system company-admin)
  const [demoAdminRole] = await db.select().from(schema.roles).where(and(eq(schema.roles.companyId, DEMO_COMPANY_ID), eq(schema.roles.slug, 'company-admin')));
  let demoRoleId = demoAdminRole?.id;
  if (!demoRoleId) {
    demoRoleId = uuidv7();
    await db.insert(schema.roles).values({ id: demoRoleId, companyId: DEMO_COMPANY_ID, name: 'Company Admin', slug: 'company-admin', description: 'Administrador da empresa', isSystem: 1, scope: 'company' });
  }
  const companyAdminPerms = SYSTEM_ROLES.find((r) => r.slug === 'company-admin')!.permissions as string[];
  await ensureRolePerms(demoRoleId, companyAdminPerms);

  // 6. Demo admin user
  const [existingDemoUser] = await db.select().from(schema.users).where(and(eq(schema.users.companyId, DEMO_COMPANY_ID), eq(schema.users.email, DEMO_ADMIN_EMAIL)));
  if (!existingDemoUser) {
    const uid = uuidv7();
    await db.insert(schema.users).values({
      id: uid,
      companyId: DEMO_COMPANY_ID,
      name: 'Admin Demo',
      email: DEMO_ADMIN_EMAIL,
      passwordHash: await hashPassword(DEMO_ADMIN_PASSWORD),
      status: 'active',
      isPlatformAdmin: 0,
    });
    await db.insert(schema.userRoles).values({ userId: uid, roleId: demoRoleId, companyId: DEMO_COMPANY_ID });
  }

  // 7. Demo warehouse
  const [wh] = await db.select().from(schema.warehouses).where(and(eq(schema.warehouses.companyId, DEMO_COMPANY_ID), eq(schema.warehouses.code, 'MAIN')));
  let warehouseId = wh?.id;
  if (!warehouseId) {
    warehouseId = uuidv7();
    await db.insert(schema.warehouses).values({ id: warehouseId, companyId: DEMO_COMPANY_ID, name: 'Depósito Principal', code: 'MAIN', isDefault: 1, isActive: 1 });
  }

  // 8. Demo customer + product + variant + inventory
  const [cust] = await db.select().from(schema.customers).where(and(eq(schema.customers.companyId, DEMO_COMPANY_ID), eq(schema.customers.name, 'Cliente Demo')));
  if (!cust) {
    await db.insert(schema.customers).values({ id: uuidv7(), companyId: DEMO_COMPANY_ID, type: 'person', name: 'Cliente Demo', email: 'cliente@demo.com', status: 'active' });
  }

  const [prod] = await db.select().from(schema.products).where(and(eq(schema.products.companyId, DEMO_COMPANY_ID), eq(schema.products.sku, 'DEMO-001')));
  if (!prod) {
    const pid = uuidv7();
    await db.insert(schema.products).values({ id: pid, companyId: DEMO_COMPANY_ID, name: 'Produto Demo', slug: 'produto-demo', sku: 'DEMO-001', status: 'active', type: 'simple', price: 9990, weightG: 500 });
    const vid = uuidv7();
    await db.insert(schema.productVariants).values({ id: vid, companyId: DEMO_COMPANY_ID, productId: pid, sku: 'DEMO-001', price: 9990, weightG: 500, attributesJson: '{}', isActive: 1 });
    await db.insert(schema.inventoryItems).values({ id: uuidv7(), companyId: DEMO_COMPANY_ID, warehouseId, variantId: vid, quantity: 100, reserved: 0, minStock: 5 });
  }

  console.log('✅ platform-api seeded');
  console.log(`   Platform admin: ${PLATFORM_ADMIN_EMAIL} / ${PLATFORM_ADMIN_PASSWORD}`);
  console.log(`   Company admin:  ${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASSWORD}`);
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
