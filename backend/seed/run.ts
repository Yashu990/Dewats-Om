import { createDb } from "../src/db/client.js";
import { countRows, seedCatalogue, seedDemo } from "./seed.js";

/** Usage: npm run db:seed            → catalogue, playbooks, config defaults
 *         npm run db:seed -- --demo  → also sample locations, users and demo systems (dev only) */
const demo = process.argv.includes("--demo");
if (demo && process.env.NODE_ENV === "production") throw new Error("Refusing to load demo data in production");

const { db, pool } = createDb();
try {
  await seedCatalogue(db);
  if (demo) await seedDemo(db);
  console.log("Seeded:", await countRows(db));
} finally {
  await pool.end();
}
