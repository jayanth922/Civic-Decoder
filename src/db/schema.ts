import {
  pgTable,
  serial,
  integer,
  text,
  timestamp,
  varchar,
  jsonb,
  index,
  vector,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Civic Decoder data model.
 *
 * The shape is deliberately relational so the AWS database does real work:
 *  - `meetings` -> `agenda_items` (1:N) gives us the civic calendar.
 *  - `agenda_items` <-> `topics` (M:N via `item_topics`) powers interest ranking.
 *  - `chunks` holds the embedded source text for pgvector RAG ("ask anything").
 * Personalization is a SQL problem (join interests + district), and retrieval is
 * a pgvector problem (`embedding <=> query`). Both run inside Aurora PostgreSQL.
 */

export const cities = pgTable("cities", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  name: text("name").notNull(),
  state: varchar("state", { length: 32 }),
  // Source system metadata (e.g. Legistar client name / open-data base URL).
  sourceSystem: varchar("source_system", { length: 64 }),
  sourceUrl: text("source_url"),
  // Legistar client slug used to refresh this city, and its council-district
  // count (0 = unknown / no district personalization).
  legistarClient: varchar("legistar_client", { length: 64 }),
  districtCount: integer("district_count").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Per-key sliding-window rate limiting (protects Bedrock-calling endpoints). */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start").defaultNow().notNull(),
  count: integer("count").default(0).notNull(),
});

/** Email digest sign-ups (weekly beat digest). Send is stubbed for now. */
export const signups = pgTable(
  "signups",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    citySlug: varchar("city_slug", { length: 64 }).notNull(),
    interests: jsonb("interests").$type<string[]>().default([]),
    // Clerk user id when the signup came from a signed-in account.
    userExternalId: varchar("user_external_id", { length: 128 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("signup_email_city_idx").on(t.email, t.citySlug)],
);

/** Stories a signed-in user has saved / is following. */
export const savedItems = pgTable(
  "saved_items",
  {
    id: serial("id").primaryKey(),
    userExternalId: varchar("user_external_id", { length: 128 }).notNull(),
    agendaItemId: integer("agenda_item_id")
      .notNull()
      .references(() => agendaItems.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("saved_user_item_idx").on(t.userExternalId, t.agendaItemId),
    index("saved_user_idx").on(t.userExternalId),
  ],
);

export const meetings = pgTable(
  "meetings",
  {
    id: serial("id").primaryKey(),
    cityId: integer("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "cascade" }),
    // Stable id from the source system, used to dedupe on re-ingest.
    externalId: varchar("external_id", { length: 128 }),
    body: text("body"), // e.g. "City Council", "Planning Commission"
    title: text("title"),
    meetingDate: timestamp("meeting_date"),
    location: text("location"),
    sourceUrl: text("source_url"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("meetings_city_external_idx").on(t.cityId, t.externalId),
    index("meetings_date_idx").on(t.meetingDate),
  ],
);

export const agendaItems = pgTable(
  "agenda_items",
  {
    id: serial("id").primaryKey(),
    cityId: integer("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "cascade" }),
    meetingId: integer("meeting_id").references(() => meetings.id, {
      onDelete: "set null",
    }),
    externalId: varchar("external_id", { length: 128 }),

    // Raw, as-published title from the agenda.
    rawTitle: text("raw_title").notNull(),

    // Claude-generated, citizen-readable fields:
    plainTitle: text("plain_title"),
    plainSummary: text("plain_summary"), // "what it means" in plain language
    whoAffected: text("who_affected"), // who this impacts
    affectedAreas: jsonb("affected_areas").$type<string[]>(), // districts / neighborhoods
    actionItems: jsonb("action_items").$type<string[]>(),

    status: varchar("status", { length: 48 }), // proposed | scheduled | passed | failed | deferred
    category: varchar("category", { length: 48 }), // housing | transit | parks | safety | taxes | schools | business | other
    decidedAt: timestamp("decided_at"),

    sourceUrl: text("source_url"),
    // Real primary-source documents from Legistar (staff reports, exhibits, …).
    attachments: jsonb("attachments")
      .$type<{ name: string; url: string }[]>()
      .default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("agenda_city_external_idx").on(t.cityId, t.externalId),
    index("agenda_category_idx").on(t.category),
    index("agenda_decided_idx").on(t.decidedAt),
  ],
);

export const topics = pgTable("topics", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 48 }).notNull().unique(),
  label: text("label").notNull(),
});

export const itemTopics = pgTable(
  "item_topics",
  {
    agendaItemId: integer("agenda_item_id")
      .notNull()
      .references(() => agendaItems.id, { onDelete: "cascade" }),
    topicId: integer("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("item_topic_idx").on(t.agendaItemId, t.topicId),
    index("item_topic_topic_idx").on(t.topicId),
  ],
);

/**
 * Embedded source text for retrieval. 1024 dims = Amazon Titan Text Embeddings v2.
 * The HNSW index makes `embedding <=> query` (cosine) fast at scale.
 */
export const chunks = pgTable(
  "chunks",
  {
    id: serial("id").primaryKey(),
    cityId: integer("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "cascade" }),
    agendaItemId: integer("agenda_item_id").references(() => agendaItems.id, {
      onDelete: "cascade",
    }),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 1024 }),
    sourceUrl: text("source_url"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("chunks_embedding_idx").using(
      "hnsw",
      t.embedding.op("vector_cosine_ops"),
    ),
    index("chunks_city_idx").on(t.cityId),
  ],
);

/** Signed-in users: Clerk id + their synced edition preferences. */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  externalAuthId: varchar("external_auth_id", { length: 128 }).unique(),
  // Synced edition preferences for signed-in users (cross-device).
  prefs: jsonb("prefs").$type<{
    citySlug: string;
    district: string | null;
    interests: string[];
  }>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type AgendaItem = typeof agendaItems.$inferSelect;
export type Meeting = typeof meetings.$inferSelect;
export type City = typeof cities.$inferSelect;
export type Chunk = typeof chunks.$inferSelect;
