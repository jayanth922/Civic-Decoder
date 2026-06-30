/**
 * Verify each "source document" link actually loads the matter (not a Legistar
 * "Invalid parameters!" page). Broken ones are set NULL so the item simply
 * doesn't render a dead link — its validated PDF documents remain the record.
 *
 *   npm run validate:sources
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { sql } from "../src/db";

const ERROR_RE = /invalid parameter|could not be found|object reference|runtime error/i;

async function loadsRecord(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return false;
    const body = await res.text();
    return !ERROR_RE.test(body);
  } catch {
    return false;
  }
}

async function main() {
  const rows = await sql<{ id: number; source_url: string }[]>`
    SELECT id, source_url FROM agenda_items WHERE source_url IS NOT NULL
  `;
  console.log(`Checking ${rows.length} source links…`);

  const cache = new Map<string, boolean>();
  let i = 0;
  let nulled = 0;
  async function worker() {
    while (i < rows.length) {
      const r = rows[i++];
      let ok = cache.get(r.source_url);
      if (ok === undefined) {
        ok = await loadsRecord(r.source_url);
        cache.set(r.source_url, ok);
      }
      if (!ok) {
        await sql`UPDATE agenda_items SET source_url = NULL WHERE id = ${r.id}`;
        nulled++;
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));

  console.log(`Done. ${nulled} broken source links removed; ${rows.length - nulled} valid.`);
  await sql.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
