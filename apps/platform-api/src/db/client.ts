import { Database } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadEnv } from '@dk/config';
import * as schema from './schema';

const env = loadEnv();
const dbPath = env.PLATFORM_DB_URL.replace(/^file:/, '');
mkdirSync(dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath);
sqlite.exec('PRAGMA foreign_keys = ON;');
sqlite.exec('PRAGMA journal_mode = WAL;');

export const db = drizzle(sqlite, { schema });
export { schema };
export type DB = typeof db;
