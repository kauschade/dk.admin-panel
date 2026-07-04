import { db, schema } from './client';
import { eq } from 'drizzle-orm';
import { DEMO_COMPANY_ID, DEMO_PLAN_ID, FEATURE_KEYS } from '@dk/contracts';
import { uuidv7 } from '@dk/auth';

async function seed() {
  console.log('Seeding commercial-api...');

  // Features
  const featureIds = new Map<string, string>();
  for (const f of FEATURE_KEYS) {
    const [existing] = await db.select().from(schema.features).where(eq(schema.features.key, f.key));
    if (existing) {
      featureIds.set(f.key, existing.id);
    } else {
      const id = uuidv7();
      await db.insert(schema.features).values({ id, key: f.key, name: f.name });
      featureIds.set(f.key, id);
    }
  }

  // Default plan
  const [existingPlan] = await db.select().from(schema.plans).where(eq(schema.plans.id, DEMO_PLAN_ID));
  if (!existingPlan) {
    await db.insert(schema.plans).values({
      id: DEMO_PLAN_ID,
      name: 'Pro',
      slug: 'pro',
      maxUsers: 25,
      maxProducts: 10000,
      maxStorageMb: 5120,
      description: 'Plano padrão de desenvolvimento',
      isActive: 1,
    });
  }

  // Plan features: everything except financial + marketplace (future modules)
  for (const f of FEATURE_KEYS) {
    const featureId = featureIds.get(f.key)!;
    const enabled = !['financial', 'marketplace'].includes(f.key) ? 1 : 0;
    await db
      .insert(schema.planFeatures)
      .values({ planId: DEMO_PLAN_ID, featureId, enabled })
      .onConflictDoUpdate({ target: [schema.planFeatures.planId, schema.planFeatures.featureId], set: { enabled } });
  }

  // Demo company license + active status
  const [lic] = await db.select().from(schema.licenses).where(eq(schema.licenses.companyId, DEMO_COMPANY_ID));
  if (!lic) {
    await db.insert(schema.licenses).values({
      companyId: DEMO_COMPANY_ID,
      planId: DEMO_PLAN_ID,
      status: 'active',
      seats: 25,
      startsAt: Date.now(),
      expiresAt: null,
    });
  }
  await db
    .insert(schema.companyStatus)
    .values({ companyId: DEMO_COMPANY_ID, isActive: 1, reason: 'seed', updatedAt: Date.now() })
    .onConflictDoUpdate({ target: schema.companyStatus.companyId, set: { isActive: 1, updatedAt: Date.now() } });

  console.log('✅ commercial-api seeded');
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
