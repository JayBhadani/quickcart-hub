import "server-only";
import path from "node:path";
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { syncPricesIfNewer } from "../services/compare";
import { seedIfEmpty } from "./seed";

export type DB = PostgresJsDatabase<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/**
 * Two ways to run Postgres:
 *  - DATABASE_URL set (Supabase / Neon / any Postgres) -> postgres.js driver.
 *  - not set -> PGlite, a real Postgres compiled to WASM, stored in a local
 *    folder. Zero setup for reviewers; same SQL, same migrations.
 */
async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(url, { max: 5, prepare: false });
    const db = drizzlePostgres(client, { schema });
    await migrate(db, { migrationsFolder: MIGRATIONS });
    return db;
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir =
    process.env.PGLITE_DIR ?? (process.env.VERCEL ? "/tmp/quickcart-pglite" : path.join(process.cwd(), ".pglite"));
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as DB;
}

const globalForDb = globalThis as unknown as { __qcDb?: Promise<DB> };

/** Lazily connects, migrates and seeds once per server process. */
export function getDb(): Promise<DB> {
  if (!globalForDb.__qcDb) {
    globalForDb.__qcDb = connect()
      .then(async (db) => {
        await seedIfEmpty(db);
        await syncPricesIfNewer(db);
        return db;
      })
      .catch((err) => {
        globalForDb.__qcDb = undefined; // allow a retry on the next request
        throw err;
      });
  }
  return globalForDb.__qcDb;
}

export { schema };
