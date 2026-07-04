import { Elysia } from 'elysia';
import { cors } from '@elysiajs/cors';
import { loadEnv } from '@dk/config';
import { createLogger } from '@dk/logger';
import { errorHandler } from '@dk/service-kit';
import { authRoutes } from './auth.routes';
import { proxyRoutes } from './proxy';
import { db, schema } from './db/client';

const env = loadEnv();
const log = createLogger('gateway');

/** Helmet-like security headers. */
const securityHeaders = new Elysia({ name: 'security-headers' }).onAfterHandle(({ set }) => {
  set.headers['x-content-type-options'] = 'nosniff';
  set.headers['x-frame-options'] = 'DENY';
  set.headers['referrer-policy'] = 'no-referrer';
  set.headers['x-dns-prefetch-control'] = 'off';
  set.headers['strict-transport-security'] = 'max-age=15552000; includeSubDomains';
  set.headers['permissions-policy'] = 'geolocation=(), microphone=(), camera=()';
});

const app = new Elysia()
  .use(errorHandler)
  .use(
    cors({
      // Exact origins from env, plus any localhost/127.0.0.1 port in development
      // (Vite may fall back to :5174, and 127.0.0.1 != localhost for CORS).
      origin: [
        ...env.CORS_ORIGIN.split(','),
        ...(env.NODE_ENV !== 'production' ? [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/] : []),
      ],
      credentials: true,
      allowedHeaders: ['content-type', 'authorization', 'x-company-id', 'idempotency-key'],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    }),
  )
  .use(securityHeaders)
  .get('/health', () => ({ status: 'ok', service: 'gateway' }))
  .use(authRoutes)
  .use(proxyRoutes)
  // Best-effort request log (observability at the edge)
  .onAfterResponse(({ request, set }) => {
    try {
      const url = new URL(request.url);
      db.insert(schema.requestLogs)
        .values({ method: request.method, path: url.pathname, status: Number(set.status ?? 200), ip: request.headers.get('x-forwarded-for') })
        .then(() => {})
        .catch(() => {});
    } catch {
      /* ignore */
    }
  })
  .listen(env.GATEWAY_PORT);

log.info(`gateway listening on :${env.GATEWAY_PORT}`);

export type GatewayApp = typeof app;
