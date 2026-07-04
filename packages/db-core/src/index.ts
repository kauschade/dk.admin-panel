import { text, integer } from 'drizzle-orm/sqlite-core';
import { uuidv7 } from '@dk/auth';

/**
 * Portable base columns. Types chosen to map cleanly onto MySQL later:
 *  - ids: CHAR(36) / TEXT
 *  - timestamps: BIGINT / INTEGER (epoch ms, UTC)
 *  - booleans: TINYINT / INTEGER 0|1
 *  - money: BIGINT / INTEGER (cents)
 */
export const idColumn = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => uuidv7());

export const timestamps = {
  createdAt: integer('created_at')
    .notNull()
    .$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at')
    .notNull()
    .$defaultFn(() => Date.now())
    .$onUpdateFn(() => Date.now()),
};

export const softDelete = {
  deletedAt: integer('deleted_at'),
};

export const auditColumns = {
  createdBy: text('created_by'),
  updatedBy: text('updated_by'),
};

/** company_id present on every tenant-scoped table. */
export const tenantColumn = () => text('company_id').notNull();

export function now(): number {
  return Date.now();
}
