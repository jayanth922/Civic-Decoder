import { db, sql } from "@/db";
import { embed, toVectorLiteral } from "./embeddings";

export interface FeedFilter {
  citySlug: string;
  interests?: string[];
  district?: string | null;
  limit?: number;
  // Explicit filters (from UI controls) — distinct from interest/district boosts.
  category?: string | null;
  status?: string | null;
  area?: string | null;
}

export interface FeedItem {
  id: number;
  plain_title: string | null;
  raw_title: string;
  plain_summary: string | null;
  who_affected: string | null;
  category: string | null;
  status: string | null;
  decided_at: string | null;
  affected_areas: string[] | null;
  source_url: string | null;
  meeting_body: string | null;
  meeting_date: string | null;
  relevance: number;
}

/**
 * Personalized civic feed.
 *
 * Ranking is a deliberate SQL problem inside Aurora:
 *   + boost items whose category is in the user's interests
 *   + boost items whose affected_areas include the user's district
 *   + recency tiebreak
 * This is intentionally explainable (not a black box) so a citizen can trust
 * why something surfaced.
 */
export async function getFeed(filter: FeedFilter): Promise<FeedItem[]> {
  const interests = filter.interests?.length ? filter.interests : null;
  const district = filter.district ?? null;
  const limit = filter.limit ?? 40;
  const fCategory = filter.category ?? null;
  const fStatus = filter.status ?? null;
  const fArea = filter.area ?? null;

  const rows = await sql<FeedItem[]>`
    SELECT
      ai.id,
      ai.plain_title,
      ai.raw_title,
      ai.plain_summary,
      ai.who_affected,
      ai.category,
      ai.status,
      ai.decided_at,
      ai.affected_areas,
      ai.source_url,
      m.body  AS meeting_body,
      m.meeting_date,
      (
        CASE WHEN ${interests}::text[] IS NOT NULL
                  AND ai.category = ANY(${interests}::text[])
             THEN 2.0 ELSE 0 END
        + CASE WHEN ${district}::text IS NOT NULL
                    AND ai.affected_areas ? ${district}::text
               THEN 1.5 ELSE 0 END
        -- de-prioritize purely procedural items (Claude tags these "other")
        - CASE WHEN ai.category = 'other' THEN 0.7 ELSE 0 END
        + 1.0 / (1 + EXTRACT(EPOCH FROM (now() - COALESCE(ai.decided_at, ai.created_at))) / 86400.0)
      ) AS relevance
    FROM agenda_items ai
    JOIN cities c ON c.id = ai.city_id
    LEFT JOIN meetings m ON m.id = ai.meeting_id
    WHERE c.slug = ${filter.citySlug}
      AND (${fCategory}::text IS NULL OR ai.category = ${fCategory}::text)
      AND (${fStatus}::text IS NULL OR ai.status = ${fStatus}::text)
      AND (${fArea}::text IS NULL OR ai.affected_areas ? ${fArea}::text)
    ORDER BY relevance DESC, COALESCE(ai.decided_at, ai.created_at) DESC
    LIMIT ${limit}
  `;
  return rows;
}

/** Semantic story search: pgvector over the corpus, returned as feed items. */
export async function searchStories(
  citySlug: string,
  query: string,
  limit = 20,
): Promise<FeedItem[]> {
  const chunks = await searchChunks(citySlug, query, 30);
  const ids: number[] = [];
  for (const c of chunks) {
    if (c.agenda_item_id && !ids.includes(c.agenda_item_id)) {
      ids.push(c.agenda_item_id);
    }
  }
  const top = ids.slice(0, limit);
  if (top.length === 0) return [];

  const rows = await sql<FeedItem[]>`
    SELECT
      ai.id, ai.plain_title, ai.raw_title, ai.plain_summary, ai.who_affected,
      ai.category, ai.status, ai.decided_at, ai.affected_areas, ai.source_url,
      m.body AS meeting_body, m.meeting_date, 0 AS relevance
    FROM agenda_items ai
    LEFT JOIN meetings m ON m.id = ai.meeting_id
    WHERE ai.id = ANY(${top})
  `;
  const byId = new Map(rows.map((r) => [r.id, r]));
  return top.map((id) => byId.get(id)).filter((r): r is FeedItem => !!r);
}

/** Whether a user has saved a given item. */
export async function isSaved(userId: string, itemId: number): Promise<boolean> {
  const [row] = await sql<{ one: number }[]>`
    SELECT 1 AS one FROM saved_items
    WHERE user_external_id = ${userId} AND agenda_item_id = ${itemId} LIMIT 1
  `;
  return !!row;
}

/** A user's saved stories, newest-saved first, as feed items. */
export async function getSavedItems(userId: string): Promise<FeedItem[]> {
  return sql<FeedItem[]>`
    SELECT
      ai.id, ai.plain_title, ai.raw_title, ai.plain_summary, ai.who_affected,
      ai.category, ai.status, ai.decided_at, ai.affected_areas, ai.source_url,
      m.body AS meeting_body, m.meeting_date, 0 AS relevance
    FROM saved_items s
    JOIN agenda_items ai ON ai.id = s.agenda_item_id
    LEFT JOIN meetings m ON m.id = ai.meeting_id
    WHERE s.user_external_id = ${userId}
    ORDER BY s.created_at DESC
  `;
}

export async function getItem(id: number) {
  const [item] = await sql`
    SELECT ai.*, m.body AS meeting_body, m.meeting_date, m.title AS meeting_title,
           c.slug AS city_slug, c.name AS city_name
    FROM agenda_items ai
    LEFT JOIN meetings m ON m.id = ai.meeting_id
    JOIN cities c ON c.id = ai.city_id
    WHERE ai.id = ${id}
    LIMIT 1
  `;
  return item ?? null;
}

export interface RetrievedChunk {
  id: number;
  content: string;
  agenda_item_id: number | null;
  source_url: string | null;
  plain_title: string | null;
  raw_title: string | null;
  distance: number;
}

/**
 * pgvector semantic retrieval over the civic corpus — the heart of "ask anything".
 * Cosine distance via the HNSW index (`embedding <=> query`).
 */
export async function searchChunks(
  citySlug: string,
  query: string,
  k = 6,
  agendaItemId?: number | null,
): Promise<RetrievedChunk[]> {
  const queryVec = toVectorLiteral(await embed(query));
  const scoped = agendaItemId ?? null;
  const rows = await sql<RetrievedChunk[]>`
    SELECT
      ch.id,
      ch.content,
      ch.agenda_item_id,
      ch.source_url,
      ai.plain_title,
      ai.raw_title,
      ch.embedding <=> ${queryVec}::vector AS distance
    FROM chunks ch
    JOIN cities c ON c.id = ch.city_id
    LEFT JOIN agenda_items ai ON ai.id = ch.agenda_item_id
    WHERE c.slug = ${citySlug}
      AND (${scoped}::int IS NULL OR ch.agenda_item_id = ${scoped}::int)
    ORDER BY ch.embedding <=> ${queryVec}::vector
    LIMIT ${k}
  `;
  return rows;
}

export interface CityRow {
  slug: string;
  name: string;
  state: string | null;
  district_count: number;
  legistar_client: string | null;
}

export async function getCityInfo(slug: string): Promise<CityRow | null> {
  const [city] = await sql<CityRow[]>`
    SELECT slug, name, state, district_count, legistar_client
    FROM cities WHERE slug = ${slug} LIMIT 1
  `;
  return city ?? null;
}

/** Cities directory with story counts — only those that actually have data. */
export async function listCitiesWithCounts() {
  return sql<
    { slug: string; name: string; state: string | null; district_count: number; items: number }[]
  >`
    SELECT c.slug, c.name, c.state, c.district_count,
           count(ai.id)::int AS items
    FROM cities c
    LEFT JOIN agenda_items ai ON ai.city_id = c.id
    GROUP BY c.id
    HAVING count(ai.id) > 0
    ORDER BY c.name
  `;
}

/**
 * When this city's data was last refreshed. Chunks are deleted + re-inserted on
 * every (re)ingest, so their newest timestamp tracks the last refresh/enrichment
 * — unlike agenda_items.created_at, which only marks first insert.
 */
export async function lastUpdated(citySlug: string): Promise<Date | null> {
  const [row] = await sql<{ ts: Date | null }[]>`
    SELECT max(ch.created_at) AS ts
    FROM chunks ch JOIN cities c ON c.id = ch.city_id
    WHERE c.slug = ${citySlug}
  `;
  return row?.ts ?? null;
}

// Keep the Drizzle client referenced for callers that prefer the ORM.
export { db };
