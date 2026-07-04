import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client';
import { isValidCNPJ } from '@dk/contracts';
import { NotFoundError } from '@dk/errors';

const CNPJ_TTL = 1000 * 60 * 60 * 24 * 7; // 7 days

/** Validates CNPJ (format + check digits) with a cache table. */
export async function validateCnpj(cnpjRaw: string) {
  const cnpj = cnpjRaw.replace(/\D/g, '');
  const now = Date.now();
  const [cached] = await db.select().from(schema.cnpjCache).where(eq(schema.cnpjCache.cnpj, cnpj));
  if (cached && cached.expiresAt > now) {
    return { cnpj, valid: !!cached.valid, status: cached.status };
  }
  const valid = isValidCNPJ(cnpj);
  const status = valid ? 'valid' : 'invalid';
  await db
    .insert(schema.cnpjCache)
    .values({ cnpj, valid: valid ? 1 : 0, status, raw: null, checkedAt: now, expiresAt: now + CNPJ_TTL })
    .onConflictDoUpdate({
      target: schema.cnpjCache.cnpj,
      set: { valid: valid ? 1 : 0, status, checkedAt: now, expiresAt: now + CNPJ_TTL },
    });
  return { cnpj, valid, status };
}

export async function getCompanyStatus(companyId: string) {
  const [row] = await db.select().from(schema.companyStatus).where(eq(schema.companyStatus.companyId, companyId));
  return row ?? { companyId, isActive: 1, reason: null, updatedAt: Date.now() };
}

export async function setCompanyStatus(companyId: string, isActive: boolean, reason?: string) {
  await db
    .insert(schema.companyStatus)
    .values({ companyId, isActive: isActive ? 1 : 0, reason: reason ?? null, updatedAt: Date.now() })
    .onConflictDoUpdate({
      target: schema.companyStatus.companyId,
      set: { isActive: isActive ? 1 : 0, reason: reason ?? null, updatedAt: Date.now() },
    });
  return getCompanyStatus(companyId);
}

export async function getLicense(companyId: string) {
  const [lic] = await db.select().from(schema.licenses).where(eq(schema.licenses.companyId, companyId));
  return lic ?? null;
}

export async function upsertLicense(companyId: string, input: { planId: string; seats?: number; status?: string; expiresAt?: number | null }) {
  const existing = await getLicense(companyId);
  if (existing) {
    await db
      .update(schema.licenses)
      .set({ planId: input.planId, seats: input.seats ?? existing.seats, status: input.status ?? existing.status, expiresAt: input.expiresAt ?? existing.expiresAt })
      .where(eq(schema.licenses.id, existing.id));
    return getLicense(companyId);
  }
  await db.insert(schema.licenses).values({
    companyId,
    planId: input.planId,
    seats: input.seats ?? 5,
    status: input.status ?? 'active',
    startsAt: Date.now(),
    expiresAt: input.expiresAt ?? null,
  });
  return getLicense(companyId);
}

/**
 * Central eligibility check consumed by the Platform API before sensitive operations.
 * Returns whether the company is active, its seat limit, and enabled features.
 */
export async function getEligibility(companyId: string) {
  const status = await getCompanyStatus(companyId);
  const license = await getLicense(companyId);
  const now = Date.now();

  const licenseValid = !!license && license.status === 'active' && (!license.expiresAt || license.expiresAt > now);

  let plan = null;
  let planFeatureRows: { key: string; enabled: boolean }[] = [];
  if (license) {
    [plan] = await db.select().from(schema.plans).where(eq(schema.plans.id, license.planId));
    const rows = await db
      .select({ key: schema.features.key, enabled: schema.planFeatures.enabled })
      .from(schema.planFeatures)
      .innerJoin(schema.features, eq(schema.features.id, schema.planFeatures.featureId))
      .where(eq(schema.planFeatures.planId, license.planId));
    planFeatureRows = rows.map((r) => ({ key: r.key, enabled: !!r.enabled }));
  }

  // Apply per-company overrides
  const overrides = await db
    .select({ key: schema.features.key, enabled: schema.companyFeatureOverrides.enabled })
    .from(schema.companyFeatureOverrides)
    .innerJoin(schema.features, eq(schema.features.id, schema.companyFeatureOverrides.featureId))
    .where(eq(schema.companyFeatureOverrides.companyId, companyId));

  const featureMap = new Map<string, boolean>();
  planFeatureRows.forEach((f) => featureMap.set(f.key, f.enabled));
  overrides.forEach((o) => featureMap.set(o.key, !!o.enabled));

  return {
    companyId,
    active: !!status.isActive && licenseValid,
    isActive: !!status.isActive,
    licenseValid,
    seats: license?.seats ?? 0,
    plan: plan ? { id: plan.id, name: plan.name, slug: plan.slug, maxUsers: plan.maxUsers, maxProducts: plan.maxProducts } : null,
    features: Object.fromEntries(featureMap),
  };
}

export async function listPlans() {
  return db.select().from(schema.plans);
}

export async function getPlan(id: string) {
  const [plan] = await db.select().from(schema.plans).where(eq(schema.plans.id, id));
  if (!plan) throw new NotFoundError('Plano não encontrado');
  return plan;
}

export async function listFeatures() {
  return db.select().from(schema.features);
}

export async function setFeatureOverride(companyId: string, featureId: string, enabled: boolean, reason?: string) {
  await db
    .insert(schema.companyFeatureOverrides)
    .values({ companyId, featureId, enabled: enabled ? 1 : 0, reason: reason ?? null })
    .onConflictDoUpdate({
      target: [schema.companyFeatureOverrides.companyId, schema.companyFeatureOverrides.featureId],
      set: { enabled: enabled ? 1 : 0, reason: reason ?? null },
    });
  return { companyId, featureId, enabled };
}
