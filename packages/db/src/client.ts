import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema.js";

export type Database = ReturnType<typeof createDb>;

/**
 * Create a Drizzle client backed by Neon serverless HTTP driver.
 * Pass DATABASE_URL explicitly, or rely on process.env.DATABASE_URL.
 */
export function createDb(connectionString?: string) {
  const url = connectionString ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is required. Set it in .env or pass it to createDb().",
    );
  }

  const sql = neon(url);
  return drizzle(sql, { schema });
}

/** Lazy singleton for apps that share one connection helper */
let _db: Database | undefined;

export function getDb(): Database {
  if (!_db) {
    _db = createDb();
  }
  return _db;
}
