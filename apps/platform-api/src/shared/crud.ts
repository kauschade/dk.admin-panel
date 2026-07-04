import { Elysia } from 'elysia';
import { and, eq, isNull, like, or, sql, desc, asc, type SQL } from 'drizzle-orm';
import type { ZodSchema } from 'zod';
import { NotFoundError } from '@dk/errors';
import { authorize, type AuthContext } from '@dk/service-kit';
import { paginationSchema } from '@dk/contracts';
import { db } from '../db/client';
import { parse } from './validate';
import { audit } from './audit';
import { companyScope } from './tenant';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface CrudOptions {
  path: string;
  resource: string; // permission + audit prefix, e.g. 'product'
  table: any; // drizzle table; must expose id, companyId, (deletedAt?)
  createSchema: ZodSchema;
  updateSchema: ZodSchema;
  searchColumns?: any[];
  softDelete?: boolean;
  /** Map validated create input to a DB row (e.g. compute slug). */
  mapCreate?: (input: any, ctx: AuthContext, companyId: string) => any | Promise<any>;
  mapUpdate?: (input: any, current: any, ctx: AuthContext) => any | Promise<any>;
}

/** Generates tenant-scoped CRUD routes with RBAC, soft delete, pagination and audit. */
export function crudRoutes(opts: CrudOptions) {
  const { table, resource } = opts;
  const soft = opts.softDelete ?? true;

  const tenantFilter = (companyId: string): SQL => {
    const base = eq(table.companyId, companyId);
    if (soft && table.deletedAt) return and(base, isNull(table.deletedAt))!;
    return base;
  };

  return new Elysia({ name: `crud-${resource}` })
    // LIST
    .get(opts.path, async ({ auth, query, headers }) => {
      const ctx = authorize(auth as AuthContext, `${resource}:read`);
      const companyId = companyScope(ctx, headers['x-company-id']);
      const p = parse(paginationSchema, query);

      let where = tenantFilter(companyId);
      if (p.search && opts.searchColumns?.length) {
        const term = `%${p.search}%`;
        const search = or(...opts.searchColumns.map((c) => like(c, term)));
        where = and(where, search)!;
      }

      const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(table).where(where);
      const orderCol = (p.sort && table[p.sort]) || table.createdAt || table.id;
      const rows = await db
        .select()
        .from(table)
        .where(where)
        .orderBy(p.order === 'asc' ? asc(orderCol) : desc(orderCol))
        .limit(p.limit)
        .offset((p.page - 1) * p.limit);

      return { data: rows, meta: { page: p.page, limit: p.limit, total: Number(count), totalPages: Math.ceil(Number(count) / p.limit) } };
    })

    // GET ONE
    .get(`${opts.path}/:id`, async ({ auth, params, headers }) => {
      const ctx = authorize(auth as AuthContext, `${resource}:read`);
      const companyId = companyScope(ctx, headers['x-company-id']);
      const [row] = await db.select().from(table).where(and(tenantFilter(companyId), eq(table.id, params.id)));
      if (!row) throw new NotFoundError(`${resource} não encontrado`);
      return { data: row };
    })

    // CREATE
    .post(opts.path, async ({ auth, body, headers, set }) => {
      const ctx = authorize(auth as AuthContext, `${resource}:create`);
      const companyId = companyScope(ctx, headers['x-company-id']);
      const input = parse(opts.createSchema, body);
      const row = opts.mapCreate ? await opts.mapCreate(input, ctx, companyId) : { ...input, companyId };
      row.companyId = companyId;
      const [created] = await db.insert(table).values(row).returning();
      await audit(ctx, { action: 'create', resource, resourceId: created.id, after: created });
      set.status = 201;
      return { data: created };
    })

    // UPDATE
    .patch(`${opts.path}/:id`, async ({ auth, params, body, headers }) => {
      const ctx = authorize(auth as AuthContext, `${resource}:update`);
      const companyId = companyScope(ctx, headers['x-company-id']);
      const [current] = await db.select().from(table).where(and(tenantFilter(companyId), eq(table.id, params.id)));
      if (!current) throw new NotFoundError(`${resource} não encontrado`);
      const input = parse(opts.updateSchema, body);
      const patch = opts.mapUpdate ? await opts.mapUpdate(input, current, ctx) : input;
      const [updated] = await db
        .update(table)
        .set(patch)
        .where(and(eq(table.companyId, companyId), eq(table.id, params.id)))
        .returning();
      await audit(ctx, { action: 'update', resource, resourceId: params.id, before: current, after: updated });
      return { data: updated };
    })

    // DELETE (soft when supported)
    .delete(`${opts.path}/:id`, async ({ auth, params, headers }) => {
      const ctx = authorize(auth as AuthContext, `${resource}:delete`);
      const companyId = companyScope(ctx, headers['x-company-id']);
      const [current] = await db.select().from(table).where(and(tenantFilter(companyId), eq(table.id, params.id)));
      if (!current) throw new NotFoundError(`${resource} não encontrado`);
      if (soft && table.deletedAt) {
        await db.update(table).set({ deletedAt: Date.now() }).where(and(eq(table.companyId, companyId), eq(table.id, params.id)));
      } else {
        await db.delete(table).where(and(eq(table.companyId, companyId), eq(table.id, params.id)));
      }
      await audit(ctx, { action: 'delete', resource, resourceId: params.id, before: current });
      return { data: { id: params.id, deleted: true } };
    });
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}
