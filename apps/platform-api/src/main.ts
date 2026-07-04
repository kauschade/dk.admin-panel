import { Elysia } from 'elysia';
import { loadEnv } from '@dk/config';
import { createLogger } from '@dk/logger';
import { errorHandler, internalAuth } from '@dk/service-kit';
import { companiesRoutes } from './modules/companies.routes';
import { usersRoutes } from './modules/users.routes';
import { rolesRoutes } from './modules/roles.routes';
import { productsRoutes } from './modules/products.routes';
import { inventoryRoutes } from './modules/inventory.routes';
import { ordersRoutes } from './modules/orders.routes';
import { simpleRoutes } from './modules/simple.routes';
import { filesRoutes } from './modules/files.routes';
import { miscRoutes } from './modules/misc.routes';
import { internalAuthRoutes } from './modules/internal-auth.routes';

const env = loadEnv();
const log = createLogger('platform-api');

const app = new Elysia()
  .use(errorHandler)
  .get('/health', () => ({ status: 'ok', service: 'platform-api' }))
  .use(internalAuth(env.SERVICE_JWT_SECRET))
  .use(internalAuthRoutes)
  .use(companiesRoutes)
  .use(usersRoutes)
  .use(rolesRoutes)
  .use(productsRoutes)
  .use(inventoryRoutes)
  .use(ordersRoutes)
  .use(simpleRoutes)
  .use(filesRoutes)
  .use(miscRoutes)
  .listen(env.PLATFORM_PORT);

log.info(`platform-api listening on :${env.PLATFORM_PORT}`);

export type PlatformApp = typeof app;
