import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env"),
});

const client = neon(process.env.DATABASE_URL!);
const db = drizzle(client);

const migration = readFileSync(
  resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../drizzle/0003_easy_scorpion.sql",
  ),
  "utf8",
);

const statements = migration
  .split("--> statement-breakpoint")
  .map((s) => s.trim())
  .filter(Boolean);

for (const statement of statements) {
  console.log(">", statement.slice(0, 90).replace(/\s+/g, " "));
  await db.execute(sql.raw(statement));
}

const users = await db.execute(sql.raw(`SELECT id, email FROM users`));
console.log("users:", users.rows ?? users);
console.log("Repair complete");
