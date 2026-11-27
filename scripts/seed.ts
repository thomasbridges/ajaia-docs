/**
 * Seeds demo users and documents. Idempotent and non-destructive.
 * Note: local PGlite allows one process at a time, so stop `npm run dev`
 * first (dev already auto-seeds on first start anyway).
 */
import { getDb } from "@/server/db/client";
import { seed } from "@/server/db/seed";

async function main() {
  const db = await getDb();
  await seed(db);
  console.log(
    "Seed complete: alice@ajaia.test, bob@ajaia.test, carol@ajaia.test (password: demo1234)",
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
