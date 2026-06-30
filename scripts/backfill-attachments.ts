/**
 * Backfill real Legistar attachments onto already-ingested items — no LLM calls.
 *   npm run backfill:attachments
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { fetchAttachments } from "../src/lib/sources/legistar";
import { sql } from "../src/db";

async function main() {
  const rows = await sql<
    { id: number; external_id: string; legistar_client: string }[]
  >`
    SELECT ai.id, ai.external_id, c.legistar_client
    FROM agenda_items ai
    JOIN cities c ON c.id = ai.city_id
    WHERE c.legistar_client IS NOT NULL
      AND ai.external_id LIKE 'matter-%'
      AND (ai.attachments IS NULL OR ai.attachments = '[]'::jsonb)
  `;
  console.log(`Backfilling attachments for ${rows.length} items…`);

  let i = 0;
  let withDocs = 0;
  const workers = Array.from({ length: 6 }, async () => {
    while (i < rows.length) {
      const r = rows[i++];
      const matterId = Number(r.external_id.replace("matter-", ""));
      if (!Number.isFinite(matterId)) continue;
      const docs = await fetchAttachments(r.legistar_client, matterId);
      await sql`UPDATE agenda_items SET attachments = ${sql.json(docs)} WHERE id = ${r.id}`;
      if (docs.length) withDocs++;
    }
  });
  await Promise.all(workers);

  console.log(`Done. ${withDocs}/${rows.length} items now have documents.`);
  await sql.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
