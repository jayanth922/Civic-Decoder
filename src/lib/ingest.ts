import { completeJSON } from "./llm";
import { embed, toVectorLiteral } from "./embeddings";
import { fetchPdfText } from "./pdf";
import { TOPIC_SLUGS } from "./topics";
import { sql } from "@/db";

/** Metadata for the city an ingest run belongs to. */
export interface CityMeta {
  slug: string;
  name: string;
  state: string;
  legistarClient?: string | null;
  districtCount?: number;
}

/** A raw civic record from any source (Legistar API, open data, or PDF parse). */
export interface RawRecord {
  externalId: string;
  rawTitle: string;
  rawText: string; // full text we embed + reason over
  sourceUrl?: string;
  meetingExternalId?: string;
  meetingBody?: string; // "City Council", "Planning Commission"
  meetingTitle?: string;
  meetingDate?: string; // ISO
  location?: string;
  status?: string; // pre-known status if the source provides it
  decidedAt?: string; // ISO
  attachments?: { name: string; url: string }[];
}

interface Extraction {
  plainTitle: string;
  plainSummary: string;
  whoAffected: string;
  affectedAreas: string[];
  actionItems: string[];
  status: string;
  category: string;
  topics: string[];
  councilDistrict: number | null;
}

const EXTRACTION_SYSTEM = `You are a civic translator. You turn dense, jargon-filled city government agenda items into clear, neutral, plain-language explanations a resident can understand in 10 seconds. You never editorialize, never take a political side, and never invent facts that are not supported by the text. If something is unknown, say so plainly.`;

function extractionPrompt(
  rec: RawRecord,
  city: CityMeta,
  docText: string,
): string {
  const dc = city.districtCount ?? 0;
  const districtField =
    dc > 0
      ? `the ${city.name} City Council district number (1-${dc}) this most affects, IF a specific neighborhood, street, or place is named that you can confidently map to a district using your knowledge of ${city.name}, ${city.state}; otherwise null`
      : `always null (districts are not tracked for this city)`;
  const docSection = docText
    ? `\n\nSTAFF REPORT / DOCUMENT (decode primarily from this):\n${docText.slice(0, 7000)}`
    : "";
  return `Here is a city government agenda item from ${city.name}, ${city.state}.

TITLE: ${rec.rawTitle}

TEXT:
${rec.rawText.slice(0, 4000)}${docSection}

Return ONLY a JSON object with these fields:
{
  "plainTitle": "a short, plain-language headline (max ~12 words)",
  "plainSummary": "2-3 sentences: what this item actually is and what would change, in plain English",
  "whoAffected": "one sentence naming who in the city this most affects (renters, drivers, a specific neighborhood, small businesses, etc.)",
  "affectedAreas": ["named neighborhoods, districts, or streets mentioned; [] if citywide/none"],
  "actionItems": ["concrete things a resident could do, e.g. 'Comment at the Aug 12 meeting'; [] if none"],
  "status": "one of: proposed | scheduled | passed | failed | deferred | informational",
  "category": "one of: ${TOPIC_SLUGS.join(" | ")}",
  "topics": ["1-3 of: ${TOPIC_SLUGS.join(", ")}"],
  "councilDistrict": "${districtField}"
}

Rules:
- Plain language only. Expand acronyms. No legalese.
- Be neutral. Do not say whether it is good or bad.
- Only use facts present in the text. Only assign councilDistrict when a place is actually named and you are confident; otherwise null.`;
}

export async function extractItem(
  rec: RawRecord,
  city: CityMeta,
  docText = "",
): Promise<Extraction> {
  const out = await completeJSON<Extraction>(
    extractionPrompt(rec, city, docText),
    { system: EXTRACTION_SYSTEM, maxTokens: 900 },
  );
  // Normalize / guard the model output against the known taxonomy.
  const category = TOPIC_SLUGS.includes(out.category as never)
    ? out.category
    : "other";
  const topics = (out.topics ?? [])
    .filter((t) => TOPIC_SLUGS.includes(t as never))
    .slice(0, 3);

  // Merge an inferred council district (e.g. 4 -> "D4") into affectedAreas so
  // the existing interest/district ranking + filters work unchanged.
  const areas = Array.isArray(out.affectedAreas) ? [...out.affectedAreas] : [];
  const d = Number(out.councilDistrict);
  const dc = city.districtCount ?? 0;
  const district = Number.isInteger(d) && d >= 1 && d <= dc ? d : null;
  if (district && !areas.includes(`D${district}`)) areas.unshift(`D${district}`);

  return {
    plainTitle: out.plainTitle?.trim() || rec.rawTitle.slice(0, 80),
    plainSummary: out.plainSummary?.trim() || "",
    whoAffected: out.whoAffected?.trim() || "",
    affectedAreas: areas,
    actionItems: Array.isArray(out.actionItems) ? out.actionItems : [],
    status: out.status?.trim() || rec.status || "informational",
    category,
    topics: topics.length ? topics : [category],
    councilDistrict: district,
  };
}

/** External ids already ingested for a city — used to skip re-decoding. */
export async function existingExternalIds(
  citySlug: string,
): Promise<Set<string>> {
  const rows = await sql<{ external_id: string }[]>`
    SELECT ai.external_id
    FROM agenda_items ai
    JOIN cities c ON c.id = ai.city_id
    WHERE c.slug = ${citySlug} AND ai.external_id IS NOT NULL
  `;
  return new Set(rows.map((r) => r.external_id));
}

/** Naive word-window chunker — fine for short agenda texts. */
export function chunkText(text: string, words = 180, overlap = 40): string[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length <= words) return [text.trim()];
  const chunks: string[] = [];
  for (let i = 0; i < tokens.length; i += words - overlap) {
    chunks.push(tokens.slice(i, i + words).join(" "));
    if (i + words >= tokens.length) break;
  }
  return chunks;
}

async function ensureCity(city: CityMeta) {
  const [row] = await sql<{ id: number }[]>`
    INSERT INTO cities (slug, name, state, source_system, legistar_client, district_count)
    VALUES (${city.slug}, ${city.name}, ${city.state}, 'legistar',
            ${city.legistarClient ?? null}, ${city.districtCount ?? 0})
    ON CONFLICT (slug) DO UPDATE SET
      name = EXCLUDED.name,
      legistar_client = COALESCE(EXCLUDED.legistar_client, cities.legistar_client),
      district_count = GREATEST(EXCLUDED.district_count, cities.district_count)
    RETURNING id
  `;
  return row.id;
}

async function ensureMeeting(cityId: number, rec: RawRecord) {
  if (!rec.meetingExternalId && !rec.meetingTitle) return null;
  const [row] = await sql<{ id: number }[]>`
    INSERT INTO meetings (city_id, external_id, body, title, meeting_date, location, source_url)
    VALUES (${cityId}, ${rec.meetingExternalId ?? null}, ${rec.meetingBody ?? null},
            ${rec.meetingTitle ?? null}, ${rec.meetingDate ?? null},
            ${rec.location ?? null}, ${rec.sourceUrl ?? null})
    ON CONFLICT (city_id, external_id) DO UPDATE SET title = EXCLUDED.title
    RETURNING id
  `;
  return row.id;
}

/**
 * Full ingest for one record: extract -> upsert item -> link topics ->
 * chunk + embed -> upsert chunks. Idempotent on (city, external_id).
 */
export async function ingestRecord(
  city: CityMeta,
  rec: RawRecord,
  opts: { deep?: boolean } = {},
) {
  const cityId = await ensureCity(city);
  const meetingId = await ensureMeeting(cityId, rec);

  // Depth play: read the actual staff-report PDF so decoding + retrieval are
  // grounded in the document, not just the agenda title.
  let docText = "";
  if (opts.deep && rec.attachments?.length) {
    docText = await fetchPdfText(rec.attachments[0].url);
  }
  const ex = await extractItem(rec, city, docText);

  const [item] = await sql<{ id: number }[]>`
    INSERT INTO agenda_items
      (city_id, meeting_id, external_id, raw_title, plain_title, plain_summary,
       who_affected, affected_areas, action_items, status, category, decided_at,
       source_url, attachments)
    VALUES
      (${cityId}, ${meetingId}, ${rec.externalId}, ${rec.rawTitle}, ${ex.plainTitle},
       ${ex.plainSummary}, ${ex.whoAffected}, ${sql.json(ex.affectedAreas)},
       ${sql.json(ex.actionItems)}, ${ex.status}, ${ex.category},
       ${rec.decidedAt ?? rec.meetingDate ?? null}, ${rec.sourceUrl ?? null},
       ${sql.json(rec.attachments ?? [])})
    ON CONFLICT (city_id, external_id) DO UPDATE SET
       plain_title = EXCLUDED.plain_title,
       plain_summary = EXCLUDED.plain_summary,
       who_affected = EXCLUDED.who_affected,
       affected_areas = EXCLUDED.affected_areas,
       action_items = EXCLUDED.action_items,
       status = EXCLUDED.status,
       category = EXCLUDED.category,
       attachments = EXCLUDED.attachments
    RETURNING id
  `;
  const itemId = item.id;

  // Topics (M:N)
  for (const slug of ex.topics) {
    await sql`
      WITH t AS (
        INSERT INTO topics (slug, label) VALUES (${slug}, ${slug})
        ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
        RETURNING id
      )
      INSERT INTO item_topics (agenda_item_id, topic_id)
      SELECT ${itemId}, t.id FROM t
      ON CONFLICT (agenda_item_id, topic_id) DO NOTHING
    `;
  }

  // Replace chunks for idempotency, then embed fresh. Include the document text
  // so "Ask the Desk" can retrieve from the actual staff report.
  await sql`DELETE FROM chunks WHERE agenda_item_id = ${itemId}`;
  const body = `${rec.rawTitle}\n\n${ex.plainSummary}\n\n${rec.rawText}${
    docText ? `\n\n${docText}` : ""
  }`;
  const pieces = chunkText(body);
  for (const piece of pieces) {
    const vec = toVectorLiteral(await embed(piece));
    await sql`
      INSERT INTO chunks (city_id, agenda_item_id, content, embedding, source_url)
      VALUES (${cityId}, ${itemId}, ${piece}, ${vec}::vector, ${rec.sourceUrl ?? null})
    `;
  }

  return { itemId, chunks: pieces.length, extraction: ex };
}
