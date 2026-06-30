import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Pooled postgres.js client, created lazily on first use.
 *
 * Lazy init matters: route modules are imported during `next build`, and we do
 * NOT want a missing DATABASE_URL to crash the build. The connection is only
 * opened on the first actual query (i.e. at request time).
 *
 * One standard PostgreSQL connection string works for both:
 *   - local Postgres + pgvector (dev), and
 *   - Amazon Aurora PostgreSQL Serverless v2 (prod) — Aurora is wire-compatible.
 */

declare global {
  var __civicSql: ReturnType<typeof postgres> | undefined;
}

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and point it at your Aurora/local Postgres.",
    );
  }
  return postgres(connectionString, {
    max: 5,
    prepare: false,
    ssl: connectionString.includes("localhost")
      ? false
      : { rejectUnauthorized: false }, // Aurora/RDS use a managed CA chain
  });
}

function getClient(): ReturnType<typeof postgres> {
  if (!global.__civicSql) global.__civicSql = createClient();
  return global.__civicSql;
}

/**
 * A lazy proxy that quacks exactly like a postgres.js client: it is callable as
 * a tagged template (`sql\`...\``) and exposes methods (`sql.end()`, etc.).
 */
export const sql = new Proxy(function () {} as unknown as ReturnType<
  typeof postgres
>, {
  apply(_target, _thisArg, args: unknown[]) {
    // tagged-template call: sql`...`
    return (getClient() as unknown as (...a: unknown[]) => unknown)(...args);
  },
  get(_target, prop) {
    const value = getClient()[prop as keyof ReturnType<typeof postgres>];
    return typeof value === "function"
      ? (value as (...a: unknown[]) => unknown).bind(getClient())
      : value;
  },
}) as ReturnType<typeof postgres>;

// Drizzle instance, also lazy: `drizzle()` inspects the client on construction,
// so we defer it until `db` is actually used (keeps `next build` connection-free).
let _db: ReturnType<typeof drizzle<typeof schema>> | undefined;
function getDb() {
  if (!_db) _db = drizzle(getClient(), { schema });
  return _db;
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop) {
    const value = getDb()[prop as keyof ReturnType<typeof drizzle>];
    return typeof value === "function"
      ? (value as (...a: unknown[]) => unknown).bind(getDb())
      : value;
  },
});

export * as tables from "./schema";
