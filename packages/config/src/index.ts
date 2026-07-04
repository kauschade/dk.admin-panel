import { z } from 'zod';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';

/** Walk up from cwd to find the monorepo root .env and load it into process.env (without overriding). */
function loadDotEnv() {
  let dir = process.cwd();
  const root = parse(dir).root;
  while (true) {
    const candidate = join(dir, '.env');
    if (existsSync(candidate)) {
      const content = readFileSync(candidate, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
        if (!m) continue;
        const key = m[1];
        let val = m[2];
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (process.env[key] === undefined) process.env[key] = val;
      }
      return;
    }
    if (dir === root) return;
    dir = dirname(dir);
  }
}

/**
 * Centralized, validated environment configuration.
 * Each service calls loadEnv() once at boot; missing/invalid vars fail fast.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  SERVICE_JWT_SECRET: z.string().min(16),
  SERVICE_HMAC_SECRET: z.string().min(16),
  ENCRYPTION_KEY: z.string().length(32),

  ACCESS_TOKEN_TTL: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL: z.coerce.number().int().positive().default(2592000),

  GATEWAY_PORT: z.coerce.number().int().default(4000),
  PLATFORM_PORT: z.coerce.number().int().default(4001),
  COMMERCIAL_PORT: z.coerce.number().int().default(4002),

  PLATFORM_API_URL: z.string().url().default('http://localhost:4001'),
  COMMERCIAL_API_URL: z.string().url().default('http://localhost:4002'),

  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  DB_DIALECT: z.enum(['sqlite', 'mysql']).default('sqlite'),
  GATEWAY_DB_URL: z.string().default('./data/gateway.sqlite'),
  PLATFORM_DB_URL: z.string().default('./data/platform.sqlite'),
  COMMERCIAL_DB_URL: z.string().default('./data/commercial.sqlite'),

  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_BYTES: z.coerce.number().int().default(5_242_880),
});

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | null = null;

export function loadEnv(): AppEnv {
  if (cached) return cached;
  loadDotEnv();
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // eslint-disable-next-line no-console
    console.error('❌ Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    throw new Error('Invalid environment configuration');
  }
  cached = parsed.data;
  return cached;
}

export const isProd = () => loadEnv().NODE_ENV === 'production';
