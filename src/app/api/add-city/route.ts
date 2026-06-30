import { NextRequest, NextResponse } from "next/server";
import { fetchLegistarMatters } from "@/lib/sources/legistar";
import { ingestRecord, type CityMeta } from "@/lib/ingest";
import { getCityInfo } from "@/lib/civic";
import { citySlugify, KNOWN_DISTRICT_COUNTS } from "@/lib/city";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Candidate Legistar client slugs to try for a typed city name. */
function candidates(name: string): string[] {
  const bare = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return Array.from(new Set([bare, `cityof${bare}`, `${bare}ca`, `${bare}gov`]));
}

async function probeLegistar(name: string): Promise<string | null> {
  for (const c of candidates(name)) {
    try {
      const res = await fetch(
        `https://webapi.legistar.com/v1/${c}/matters?$top=1`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) },
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return c;
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

function titleCase(s: string) {
  return s.replace(/\b\w/g, (m) => m.toUpperCase()).trim();
}

/**
 * Set up a new city's paper on demand: probe Legistar for the typed city, and
 * if found, ingest a first batch (decode + embed) so it's immediately usable.
 * The daily cron then keeps it current. Returns the new city's slug.
 */
export async function POST(req: NextRequest) {
  const { name } = (await req.json()) as { name?: string };
  if (!name?.trim() || name.trim().length < 2) {
    return NextResponse.json({ ok: false, error: "Enter a city name." }, { status: 400 });
  }
  // Setting up a city is expensive (many Claude calls) — limit per IP.
  if (!(await rateLimit(`addcity:${clientIp(req)}`, 6, 3600))) {
    return NextResponse.json(
      { ok: false, error: "You've added several cities recently. Try again later." },
      { status: 429 },
    );
  }
  const slug = citySlugify(name);

  // Already loaded? Just switch to it.
  const existing = await getCityInfo(slug);
  if (existing) return NextResponse.json({ ok: true, slug, existing: true });

  const client = await probeLegistar(name);
  if (!client) {
    return NextResponse.json({
      ok: false,
      error: `We couldn't find "${titleCase(name)}" on a public civic-data system yet. We currently support cities on the Legistar platform.`,
    });
  }

  try {
    const records = await fetchLegistarMatters(client, 8);
    if (records.length === 0) {
      return NextResponse.json({
        ok: false,
        error: `Found ${titleCase(name)} but it has no recent agenda items to decode.`,
      });
    }
    const city: CityMeta = {
      slug,
      name: titleCase(name),
      state: "",
      legistarClient: client,
      districtCount: KNOWN_DISTRICT_COUNTS[client] ?? 0,
    };
    // Ingest with small concurrency so first-load stays well under the limit;
    // the daily cron backfills the rest.
    let added = 0;
    let i = 0;
    const workers = Array.from({ length: 4 }, async () => {
      while (i < records.length) {
        const rec = records[i++];
        try {
          await ingestRecord(city, rec);
          added++;
        } catch {
          /* skip a bad record */
        }
      }
    });
    await Promise.all(workers);
    return NextResponse.json({ ok: true, slug, name: city.name, added });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 500 },
    );
  }
}
