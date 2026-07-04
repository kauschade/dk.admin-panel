import { Elysia, t } from 'elysia';
import { loadEnv } from '@dk/config';
import { createLogger } from '@dk/logger';
import { errorHandler, internalAuth, assertAuth, authorize } from '@dk/service-kit';
import type { AuthContext } from '@dk/service-kit';
import * as svc from './modules/commercial.service';

const env = loadEnv();
const log = createLogger('commercial-api');

const app = new Elysia()
  .use(errorHandler)
  .get('/health', () => ({ status: 'ok', service: 'commercial-api' }))
  .use(internalAuth(env.SERVICE_JWT_SECRET))

  // CNPJ validation
  .post(
    '/cnpj/validate',
    async ({ body, auth }) => {
      assertAuth(auth as AuthContext);
      return svc.validateCnpj(body.cnpj);
    },
    { body: t.Object({ cnpj: t.String() }) },
  )

  // Company status & eligibility (internal, consumed by platform)
  .get('/companies/:id/status', async ({ params, auth }) => {
    assertAuth(auth as AuthContext);
    return svc.getCompanyStatus(params.id);
  })
  .post(
    '/companies/:id/status',
    async ({ params, body, auth }) => {
      authorize(auth as AuthContext, 'company:manage_all');
      return svc.setCompanyStatus(params.id, body.isActive, body.reason);
    },
    { body: t.Object({ isActive: t.Boolean(), reason: t.Optional(t.String()) }) },
  )
  .get('/companies/:id/eligibility', async ({ params, auth }) => {
    assertAuth(auth as AuthContext);
    return svc.getEligibility(params.id);
  })

  // Licenses
  .get('/companies/:id/license', async ({ params, auth }) => {
    authorize(auth as AuthContext, 'license:read');
    return svc.getLicense(params.id);
  })
  .post(
    '/companies/:id/license',
    async ({ params, body, auth }) => {
      authorize(auth as AuthContext, 'license:manage');
      return svc.upsertLicense(params.id, body);
    },
    {
      body: t.Object({
        planId: t.String(),
        seats: t.Optional(t.Number()),
        status: t.Optional(t.String()),
        expiresAt: t.Optional(t.Nullable(t.Number())),
      }),
    },
  )

  // Plans & features
  .get('/plans', async ({ auth }) => {
    assertAuth(auth as AuthContext);
    return svc.listPlans();
  })
  .get('/plans/:id', async ({ params, auth }) => {
    assertAuth(auth as AuthContext);
    return svc.getPlan(params.id);
  })
  .get('/features', async ({ auth }) => {
    assertAuth(auth as AuthContext);
    return svc.listFeatures();
  })
  .post(
    '/companies/:id/features',
    async ({ params, body, auth }) => {
      authorize(auth as AuthContext, 'license:manage');
      return svc.setFeatureOverride(params.id, body.featureId, body.enabled, body.reason);
    },
    { body: t.Object({ featureId: t.String(), enabled: t.Boolean(), reason: t.Optional(t.String()) }) },
  )

  .listen(env.COMMERCIAL_PORT);

log.info(`commercial-api listening on :${env.COMMERCIAL_PORT}`);

export type CommercialApp = typeof app;
