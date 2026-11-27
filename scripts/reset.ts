/**
 * DESTRUCTIVE: deletes all users, documents and shares, then re-seeds.
 * Useful to restore the shared demo to a clean state.
 * Usage: npm run db:reset -- --yes
 */
import { getDb } from "@/server/db/client";
import { resetAndSeed } from "@/server/db/seed";

async function main() {
  if (!process.argv.includes("--yes")) {
    console.error("This deletes ALL data. Re-run with: npm run db:reset -- --yes");
    process.exit(1);
  }
  const db = await getDb();
  await resetAndSeed(db);
  console.log("Database reset and re-seeded.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
