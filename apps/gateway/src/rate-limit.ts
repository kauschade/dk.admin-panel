import { eq } from 'drizzle-orm';
import { RateLimitError } from '@dk/errors';
import { db, schema } from './db/client';

/** Fixed-window rate limiter backed by SQLite (swap for Redis in production). */
export async function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const [row] = await db.select().from(schema.rateLimits).where(eq(schema.rateLimits.key, key));

  if (!row || row.expiresAt < now) {
    await db
      .insert(schema.rateLimits)
      .values({ key, count: 1, windowStart: now, expiresAt: now + windowMs })
      .onConflictDoUpdate({ target: schema.rateLimits.key, set: { count: 1, windowStart: now, expiresAt: now + windowMs } });
    return;
  }

  if (row.count >= limit) {
    throw new RateLimitError('Muitas requisições. Tente novamente em instantes.');
  }
  await db.update(schema.rateLimits).set({ count: row.count + 1 }).where(eq(schema.rateLimits.key, key));
}
