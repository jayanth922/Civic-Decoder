/**
 * Rebuild + validate every source-record link.
 *
 * For each matter we try the canonical `?ID=&GUID=` form, then the `?ID=` form,
 * and keep whichever actually loads the record (no "Invalid parameters!"). If
 * neither works, the link is set NULL and the item falls back to its validated
 * PDF documents. Precise check — only the literal Legistar error counts.
 *
 *   npm run fix:sources
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { sql } from "../src/db";

async function fetchGuid(client: string, matterId: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://webapi.legistar.com/v1/${client}/matters/${matterId}`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000) },
    );
    if (!res.ok) return null;
    return ((await res.json()) as { MatterGuid?: string }).MatterGuid ?? null;
  } catch {
    return null;
  }
}

async function loadsRecord(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
    if (!res.ok) return false;
    const body = await res.text();
    // Precise: a broken Legistar matter page renders the literal error text.
    return !/invalid parameters/i.test(body);
  } catch {
    return false;
  }
}

async function main() {
  const rows = await sql<{ id: number; external_id: string; client: string }[]>`
    SELECT ai.id, ai.external_id, c.legistar_client AS client
    FROM agenda_items ai JOIN cities c ON c.id = ai.city_id
    WHERE c.legistar_client IS NOT NULL AND ai.external_id LIKE 'matter-%'
  `;
  console.log(`Fixing ${rows.length} source links…`);

  let i = 0;
  let valid = 0;
  let nulled = 0;
  async function worker() {
    while (i < rows.length) {
      const r = rows[i++];
      const id = r.external_id.replace(/^matter-/, "");
      const base = `https://${r.client}.legistar.com/LegislationDetail.aspx?ID=${id}`;
      const guid = await fetchGuid(r.client, id);
      const candidates = guid ? [`${base}&GUID=${guid}`, base] : [base];

      let good: string | null = null;
      for (const url of candidates) {
        if (await loadsRecord(url)) {
          good = url;
          break;
        }
      }
      await sql`UPDATE agenda_items SET source_url = ${good} WHERE id = ${r.id}`;
      if (good) valid++;
      else nulled++;
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));

  console.log(`Done. ${valid} valid source links, ${nulled} removed (fallback to PDFs).`);
  await sql.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
