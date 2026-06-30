/**
 * One-shot schema bootstrap (non-interactive, CI/agent friendly):
 *   1. enable the pgvector extension (Aurora PostgreSQL ships it),
 *   2. generate SQL migrations from the Drizzle schema if missing,
 *   3. apply migrations with the Drizzle migrator.
 *
 * Usage: npm run db:setup
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { execSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL not set");

  // 1. Generate migrations from schema if none exist yet.
  const hasMigrations =
    existsSync("drizzle") &&
    readdirSync("drizzle").some((f) => f.endsWith(".sql"));
  if (!hasMigrations) {
    console.log("Generating migrations from schema…");
    execSync("npx drizzle-kit generate", { stdio: "inherit" });
  }

  const sql = postgres(url, {
    max: 1,
    ssl: url.includes("localhost") ? false : { rejectUnauthorized: false },
  });

  // 2. pgvector must exist before the migrator creates vector columns/indexes.
  console.log("Enabling pgvector extension…");
  await sql`CREATE EXTENSION IF NOT EXISTS vector`;

  // 3. Apply migrations.
  console.log("Applying migrations…");
  await migrate(drizzle(sql), { migrationsFolder: "drizzle" });

  await sql.end();
  console.log("Schema ready.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
