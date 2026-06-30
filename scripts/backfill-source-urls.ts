/**
 * Backfill the matter GUID into existing source links.
 *
 * Older rows stored `LegislationDetail.aspx?ID=<id>` (ID only), which some
 * Legistar portals (e.g. Stockton) reject with "invalid parameters". The
 * canonical form needs `&GUID=<guid>`. We re-fetch each matter's GUID from the
 * Legistar API and rewrite the source link.
 *
 *   npm run backfill:sources
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { sql } from "../src/db";

async function matterGuid(client: string, matterId: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://webapi.legistar.com/v1/${client}/matters/${matterId}`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000) },
    );
    if (!res.ok) return null;
    const m = (await res.json()) as { MatterGuid?: string };
    return m.MatterGuid ?? null;
  } catch {
    return null;
  }
}

async function main() {
  const rows = await sql<
    { id: number; external_id: string; client: string }[]
  >`
    SELECT ai.id, ai.external_id, c.legistar_client AS client
    FROM agenda_items ai JOIN cities c ON c.id = ai.city_id
    WHERE c.legistar_client IS NOT NULL
      AND ai.external_id LIKE 'matter-%'
      AND ai.source_url IS NOT NULL
      AND ai.source_url NOT LIKE '%GUID=%'
  `;
  console.log(`Backfilling GUIDs for ${rows.length} source links…`);

  let fixed = 0;
  let i = 0;
  async function worker() {
    while (i < rows.length) {
      const r = rows[i++];
      const matterId = r.external_id.replace(/^matter-/, "");
      const guid = await matterGuid(r.client, matterId);
      if (guid) {
        const url = `https://${r.client}.legistar.com/LegislationDetail.aspx?ID=${matterId}&GUID=${guid}`;
        await sql`UPDATE agenda_items SET source_url = ${url} WHERE id = ${r.id}`;
        fixed++;
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));

  console.log(`Done. Rewrote ${fixed}/${rows.length} source links with GUIDs.`);
  await sql.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
