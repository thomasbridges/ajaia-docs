/**
 * Applies SQL migrations from ./drizzle.
 *
 * In production this runs during `vercel-build` against the *unpooled* Neon
 * URL: PgBouncer (the pooled URL) doesn't play well with DDL in transactions.
 * Locally (no DATABASE_URL) PGlite migrates itself on first use, so this is a no-op.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) {
    console.log("No DATABASE_URL set: using local PGlite, which migrates itself on first use.");
    return;
  }
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
    console.log("Migrations applied.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
