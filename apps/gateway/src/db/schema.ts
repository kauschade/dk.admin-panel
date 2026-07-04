import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { idColumn } from '@dk/db-core';

export const sessions = sqliteTable(
  'sessions',
  {
    id: idColumn(),
    userId: text('user_id').notNull(),
    companyId: text('company_id'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    deviceLabel: text('device_label'),
    lastUsedAt: integer('last_used_at').notNull().$defaultFn(() => Date.now()),
    expiresAt: integer('expires_at').notNull(),
    revokedAt: integer('revoked_at'),
    createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
  },
  (t) => ({ userIdx: index('sessions_user_idx').on(t.userId) }),
);

export const refreshTokens = sqliteTable(
  'refresh_tokens',
  {
    id: idColumn(),
    sessionId: text('session_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    familyId: text('family_id').notNull(),
    usedAt: integer('used_at'),
    revokedAt: integer('revoked_at'),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
  },
  (t) => ({ hashIdx: index('refresh_hash_idx').on(t.tokenHash), familyIdx: index('refresh_family_idx').on(t.familyId) }),
);

export const revokedTokens = sqliteTable('revoked_tokens', {
  jti: text('jti').primaryKey(),
  userId: text('user_id'),
  reason: text('reason'),
  expiresAt: integer('expires_at').notNull(),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const requestLogs = sqliteTable('request_logs', {
  id: idColumn(),
  traceId: text('trace_id'),
  method: text('method'),
  path: text('path'),
  status: integer('status'),
  userId: text('user_id'),
  companyId: text('company_id'),
  ip: text('ip'),
  latencyMs: integer('latency_ms'),
  createdAt: integer('created_at').notNull().$defaultFn(() => Date.now()),
});

export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  windowStart: integer('window_start').notNull(),
  expiresAt: integer('expires_at').notNull(),
});
