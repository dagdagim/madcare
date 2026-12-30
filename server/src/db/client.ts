import path from 'path';
import { sql } from 'drizzle-orm';
import { drizzle as onPostgres, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate as migratePostgres } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { isLive } from '../config/live';

const migrations = { migrationsFolder: path.join(__dirname, '../../drizzle') };
const casing = 'snake_case' as const;

let current: NodePgDatabase | null = null;
let pool: Pool | null = null;
let demo = false;

/** The open database. Fails loudly if it is used before connectDB, so nothing is ever kept only in memory by accident. */
export const db = (): NodePgDatabase => {
  if (!current) throw new Error('The database is not connected.');
  return current;
};
export const isDemo = () => demo;

export const connectTo = async (url: string) => {
  pool = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_SIZE) || 10, connectionTimeoutMillis: 10000 });
  // An idle connection can be closed by the host. The pool opens a new one, so this must not stop the server.
  pool.on('error', err => console.warn('[Database] An idle connection was closed:', err.message));
  const opened = onPostgres(pool, { casing });
  await opened.execute(sql`select 1`);
  await migratePostgres(opened, migrations);
  current = opened;
  return opened;
};

/** A small PostgreSQL inside this program, for trying the system out. Everything in it is lost when the server stops. */
const connectDemo = async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const opened = drizzle(new PGlite(), { casing });
  await migrate(opened, migrations);
  current = opened as unknown as NodePgDatabase;
  demo = true;
};

const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

export const connectDB = async () => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    // On a live server this would look like it works while losing every record.
    if (isLive()) throw new Error('DATABASE_URL is not set. Add the PostgreSQL address to the environment.');
    await connectDemo();
    console.warn('[Database] DATABASE_URL is not set. Using a demo database: records are lost when the server stops.');
    return;
  }
  for (let attempt = 1; ; attempt++) {
    try {
      await connectTo(url);
      console.log('[Database] Connected to PostgreSQL.');
      return;
    } catch (err: any) {
      await closeDB();
      if (attempt >= 5) throw err;
      console.warn(`[Database] PostgreSQL did not answer (${err.cause?.message || err.message}). Trying again.`);
      await wait(attempt * 2000);
    }
  }
};

export const isDatabaseUp = () => db().execute(sql`select 1`).then(() => true, () => false);

export const closeDB = async () => {
  const open = pool;
  current = null;
  pool = null;
  await open?.end();
};
