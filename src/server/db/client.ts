import { mkdir } from "node:fs/promises";
import path from "node:path";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Database access.
 *
 * - Production (and anyone who sets DATABASE_URL): node-postgres Pool → Neon.
 * - Local dev / tests (no DATABASE_URL): PGlite, an embedded WASM Postgres.
 *   Zero setup for reviewers: no Docker, no accounts. It migrates itself on
 *   first use and (outside tests) seeds the demo users.
 *
 * Both drivers expose the same Drizzle query API, so the rest of the app is
 * typed against NodePgDatabase and never knows which one it's talking to.
 * Driver differences are confined to this file (and we avoid `rowCount` vs
 * `affectedRows` by always using `.returning()` in queries).
 *
 * The connection is created lazily so that `next build` never opens it.
 */
export type DB = NodePgDatabase<typeof schema>;

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

const globalForDb = globalThis as unknown as { __ajaiaDb?: Promise<DB> };

export function getDb(): Promise<DB> {
  globalForDb.__ajaiaDb ??= createDb().catch((err) => {
    // Don't cache a failed connection attempt.
    globalForDb.__ajaiaDb = undefined;
    throw err;
  });
  return globalForDb.__ajaiaDb;
}

async function createDb(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = new Pool({ connectionString: url, max: 3 });
    return drizzleNodePg(pool, { schema });
  }

  if (process.env.VERCEL) {
    throw new Error(
      "DATABASE_URL is not set. Connect a Postgres database (e.g. Neon) to this Vercel project.",
    );
  }

  return createPgliteDb();
}

async function createPgliteDb(): Promise<DB> {
  const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite");
  // Imported lazily so the WASM bundle is never loaded in production.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");

  const isEphemeral = dataDir.startsWith("memory://");
  if (!isEphemeral) await mkdir(dataDir, { recursive: true });

  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

  const typed = db as unknown as DB;
  if (!isEphemeral && process.env.PGLITE_AUTO_SEED !== "false") {
    const { seed } = await import("./seed");
    await seed(typed);
  }
  return typed;
}
