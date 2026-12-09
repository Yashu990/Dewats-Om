import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { fileURLToPath } from "node:url";
import pg from "pg";
import * as schema from "./schema.js";

export const MIGRATIONS_DIR = fileURLToPath(new URL("./migrations", import.meta.url));

/**
 * Connects to Supabase Postgres. Use the *session* pooler or direct connection string
 * (port 5432), not the transaction pooler: background jobs need session features.
 */
export function createDb(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL is not set (see backend/.env.example)");
  const pool = new pg.Pool({ connectionString, max: Number(process.env.DB_POOL_MAX ?? 10) });
  return { db: drizzlePg(pool, { schema }), pool };
}

export type Db = ReturnType<typeof createDb>["db"];

export async function runMigrations(connectionString?: string) {
  const { db, pool } = createDb(connectionString);
  try {
    await migratePg(db, { migrationsFolder: MIGRATIONS_DIR});
  } finally {
    await pool.end();
  }
}
