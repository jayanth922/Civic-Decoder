/**
 * Seed the civic corpus from LIVE Legistar data.
 *
 *   npm run seed                                    # San Leandro (default)
 *   npm run seed -- --client=stockton --limit=45    # any Legistar city
 *
 * Requires DATABASE_URL and Bedrock (or Anthropic) creds.
 * Run `npm run db:setup` first to create the schema + pgvector extension.
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { ingestRecord, type RawRecord, type CityMeta } from "../src/lib/ingest";
import { fetchLegistarMatters } from "../src/lib/sources/legistar";
import { KNOWN_DISTRICT_COUNTS, citySlugify } from "../src/lib/city";
import { sql } from "../src/db";

function arg(name: string, fallback?: string) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=")[1] : fallback;
}

// Display names for the Legistar clients we pre-load.
const CLIENT_NAMES: Record<string, { name: string; state: string; slug: string }> = {
  sanleandro: { name: "San Leandro", state: "CA", slug: "san-leandro" },
  stockton: { name: "Stockton", state: "CA", slug: "stockton" },
  salinas: { name: "Salinas", state: "CA", slug: "salinas" },
  sanbernardino: { name: "San Bernardino", state: "CA", slug: "san-bernardino" },
  oakland: { name: "Oakland", state: "CA", slug: "oakland" },
};

async function loadRecords(): Promise<{ city: CityMeta; records: RawRecord[] }> {
  const client = arg("client", "sanleandro")!;
  const limit = Number(arg("limit", "60"));
  const preset = CLIENT_NAMES[client];
  const city: CityMeta = {
    slug: preset?.slug ?? citySlugify(client),
    name: preset?.name ?? client,
    state: preset?.state ?? "",
    legistarClient: client,
    districtCount: KNOWN_DISTRICT_COUNTS[client] ?? 0,
  };
  console.log(`Fetching ~${limit} substantive Legistar matters for "${client}"…`);
  const records = await fetchLegistarMatters(client, limit);
  return { city, records };
}

async function main() {
  const { city, records } = await loadRecords();
  console.log(
    `Seeding ${records.length} records for ${city.name} (${city.slug})…`,
  );

  let ok = 0;
  for (const [i, rec] of records.entries()) {
    try {
      // Deep: read the actual staff-report PDFs for richer, document-grounded decoding.
      const { chunks } = await ingestRecord(city, rec, { deep: true });
      ok++;
      console.log(
        `  [${i + 1}/${records.length}] ${rec.rawTitle.slice(0, 64)}… (${chunks} chunks)`,
      );
    } catch (err) {
      console.error(`  [${i + 1}] FAILED: ${(err as Error).message}`);
    }
  }

  const [counts] = await sql`
    SELECT
      (SELECT count(*) FROM agenda_items) AS items,
      (SELECT count(*) FROM chunks)       AS chunks,
      (SELECT count(*) FROM chunks WHERE embedding IS NOT NULL) AS embedded
  `;
  console.log(
    `\nDone. ${ok}/${records.length} ingested. ` +
      `DB now has ${counts.items} items, ${counts.chunks} chunks (${counts.embedded} embedded).`,
  );
  await sql.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
