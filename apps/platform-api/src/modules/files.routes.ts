import { Elysia } from 'elysia';
import { and, eq, isNull, desc } from 'drizzle-orm';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { authorize, type AuthContext } from '@dk/service-kit';
import { loadEnv } from '@dk/config';
import { uuidv7, randomToken, sha256 } from '@dk/auth';
import { BadRequestError, NotFoundError } from '@dk/errors';
import { db, schema } from '../db/client';
import { audit } from '../shared/audit';
import { companyScope } from '../shared/tenant';

const env = loadEnv();

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']);

/** Verify declared MIME against magic bytes (defense against spoofed extensions). */
function sniffMime(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return 'application/pdf';
  // webp: RIFF....WEBP
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  return null;
}

export const filesRoutes = new Elysia({ name: 'files-routes' })
  .get('/files', async ({ auth, headers }) => {
    const ctx = authorize(auth as AuthContext, 'file:read');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const rows = await db.select().from(schema.files).where(and(eq(schema.files.companyId, companyId), isNull(schema.files.deletedAt))).orderBy(desc(schema.files.createdAt));
    return { data: rows };
  })

  .post('/files', async ({ auth, body, headers, set }) => {
    const ctx = authorize(auth as AuthContext, 'file:upload');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const file = (body as { file?: File }).file;
    if (!file) throw new BadRequestError('Arquivo ausente');
    if (file.size > env.MAX_UPLOAD_BYTES) throw new BadRequestError(`Arquivo excede ${env.MAX_UPLOAD_BYTES} bytes`);

    const buffer = new Uint8Array(await file.arrayBuffer());
    const sniffed = sniffMime(buffer);
    if (!sniffed || !ALLOWED_MIME.has(sniffed)) throw new BadRequestError('Tipo de arquivo não permitido');

    const dir = join(env.UPLOAD_DIR, companyId);
    mkdirSync(dir, { recursive: true });
    const ext = sniffed.split('/')[1].replace('jpeg', 'jpg');
    const storedName = `${randomToken(16)}.${ext}`;
    const path = join(dir, storedName);
    await Bun.write(path, buffer);

    const id = uuidv7();
    const checksum = await sha256(Array.from(buffer.slice(0, 4096)).join(','));
    await db.insert(schema.files).values({
      id,
      companyId,
      originalName: file.name.slice(0, 200),
      storedName,
      mimeType: sniffed,
      sizeBytes: file.size,
      checksum,
      storage: 'local',
      path,
      uploadedBy: ctx.userId,
    });
    await audit(ctx, { action: 'upload', resource: 'file', resourceId: id, after: { name: file.name, mime: sniffed } });
    set.status = 201;
    return { data: { id, originalName: file.name, mimeType: sniffed, sizeBytes: file.size, url: `/api/v1/platform/files/${id}/raw` } };
  })

  .delete('/files/:id', async ({ auth, params, headers }) => {
    const ctx = authorize(auth as AuthContext, 'file:delete');
    const companyId = companyScope(ctx, headers['x-company-id']);
    const [f] = await db.select().from(schema.files).where(and(eq(schema.files.companyId, companyId), eq(schema.files.id, params.id)));
    if (!f) throw new NotFoundError('Arquivo não encontrado');
    await db.update(schema.files).set({ deletedAt: Date.now() }).where(eq(schema.files.id, f.id));
    await audit(ctx, { action: 'delete', resource: 'file', resourceId: f.id });
    return { data: { id: f.id, deleted: true } };
  });
