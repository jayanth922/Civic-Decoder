import { NextRequest, NextResponse } from "next/server";
import { fetchLegistarMatters } from "@/lib/sources/legistar";
import {
  ingestRecord,
  existingExternalIds,
  type CityMeta,
  type RawRecord,
} from "@/lib/ingest";
import { DEFAULT_CITIES } from "@/lib/default-cities";
import { sql } from "@/db";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * The self-sufficient ingestion engine — no manual seeding, ever.
 *
 * 1. Ensures every default city exists (with correct name/state/districts).
 * 2. Populates any empty city, and pulls each city's newest matters,
 *    decoding from the actual staff-report PDFs.
 * 3. Optionally enriches the shallowest existing items (`?enrich=N`).
 *
 * Run daily by Vercel Cron (vercel.json). Work is globally budgeted so a run
 * always finishes within the function limit. Vercel sets Authorization to
 * `Bearer $CRON_SECRET`.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const enrich = Math.min(
    Math.max(Number(new URL(req.url).searchParams.get("enrich") ?? 0), 0),
    12,
  );

  // 1. Ensure default cities exist with correct metadata.
  for (const dc of DEFAULT_CITIES) {
    await sql`
      INSERT INTO cities (slug, name, state, source_system, legistar_client, district_count)
      VALUES (${dc.slug}, ${dc.name}, ${dc.state}, 'legistar', ${dc.legistarClient}, ${dc.districtCount})
      ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name, state = EXCLUDED.state,
        legistar_client = EXCLUDED.legistar_client,
        district_count = GREATEST(EXCLUDED.district_count, cities.district_count)
    `;
  }

  const cities = await sql<
    { slug: string; name: string; state: string | null; legistar_client: string; district_count: number }[]
  >`SELECT slug, name, state, legistar_client, district_count
    FROM cities WHERE legistar_client IS NOT NULL ORDER BY slug`;

  // Global budgets keep every run inside the function time limit.
  let newBudget = 10;
  let enrichBudget = enrich;
  const results: Record<string, { added: number; enriched: number }> = {};

  for (const c of cities) {
    const city: CityMeta = {
      slug: c.slug,
      name: c.name,
      state: c.state ?? "",
      legistarClient: c.legistar_client,
      districtCount: c.district_count,
    };
    let added = 0;
    let enriched = 0;

    try {
      const [{ count }] = await sql<{ count: number }[]>`
        SELECT count(*)::int FROM agenda_items ai JOIN cities ci ON ci.id = ai.city_id
        WHERE ci.slug = ${c.slug}`;
      const empty = count === 0;

      // 2. New matters (more on first population), decoded from the PDFs.
      if (newBudget > 0) {
        const latest = await fetchLegistarMatters(c.legistar_client, 40);
        const seen = await existingExternalIds(c.slug);
        const cap = Math.min(newBudget, empty ? 12 : 6);
        const fresh = latest.filter((r) => !seen.has(r.externalId)).slice(0, cap);
        for (const rec of fresh) {
          try {
            await ingestRecord(city, rec, { deep: true });
            added++;
            newBudget--;
          } catch {
            /* skip one bad record */
          }
        }
      }

      // 3. Enrich the shallowest existing items (with documents) deeply.
      if (enrichBudget > 0) {
        const shallow = await sql<
          { external_id: string; raw_title: string; source_url: string | null; attachments: { name: string; url: string }[] }[]
        >`
          SELECT ai.external_id, ai.raw_title, ai.source_url, ai.attachments
          FROM agenda_items ai JOIN cities ci ON ci.id = ai.city_id
          WHERE ci.slug = ${c.slug}
            AND jsonb_array_length(ai.attachments) > 0
            AND length(coalesce(ai.plain_summary,'')) < 520
          ORDER BY length(coalesce(ai.plain_summary,'')) ASC
          LIMIT ${enrichBudget}`;
        for (const s of shallow) {
          try {
            const rec: RawRecord = {
              externalId: s.external_id,
              rawTitle: s.raw_title,
              rawText: s.raw_title,
              sourceUrl: s.source_url ?? undefined,
              attachments: s.attachments,
            };
            await ingestRecord(city, rec, { deep: true });
            enriched++;
            enrichBudget--;
          } catch {
            /* skip */
          }
        }
      }
    } catch (e) {
      console.error("refresh failed for", c.slug, e);
    }
    results[c.slug] = { added, enriched };
  }

  return NextResponse.json({ ok: true, results, at: new Date().toISOString() });
}
