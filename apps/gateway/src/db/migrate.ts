import { migrate } from 'drizzle-orm/bun-sqlite/migrator';
import { db } from './client';

migrate(db, { migrationsFolder: './drizzle' });
console.log('✅ gateway migrations applied');
process.exit(0);
