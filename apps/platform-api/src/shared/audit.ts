import { db, schema } from '../db/client';
import type { AuthContext } from '@dk/service-kit';

/** Append-only audit trail. Called from use cases on write operations. */
export async function audit(
  ctx: AuthContext,
  params: { action: string; resource: string; resourceId?: string; before?: unknown; after?: unknown; ip?: string },
) {
  await db.insert(schema.auditLogs).values({
    companyId: ctx.companyId,
    actorId: ctx.userId,
    actorType: 'user',
    action: params.action,
    resource: params.resource,
    resourceId: params.resourceId,
    beforeJson: params.before ? JSON.stringify(params.before) : null,
    afterJson: params.after ? JSON.stringify(params.after) : null,
    ip: params.ip ?? null,
    traceId: ctx.traceId,
  });
}
