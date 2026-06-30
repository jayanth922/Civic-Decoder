# Architecture — The Civic Decoder

Front end on **Vercel**, data + retrieval in **Amazon Aurora PostgreSQL (pgvector)**,
intelligence from **Amazon Bedrock** (Claude + Titan), auth via **Clerk**. One standard
Postgres connection string works for both local dev and Aurora.

```mermaid
flowchart TB
    subgraph Client["🧑 Resident (browser)"]
        UI["Next.js UI — Front page · Article · Saved · Ask overlay"]
    end

    subgraph Vercel["▲ Vercel"]
        SC["Server Components<br/>(getFeed / getItem / saved)"]
        API["Route Handlers<br/>ask · add-city · save · subscribe · refresh"]
        MW["Clerk middleware<br/>(sessions, no login wall)"]
    end

    subgraph AWS["☁️ AWS"]
        subgraph Aurora["Amazon Aurora PostgreSQL — Serverless v2"]
            REL[("cities · meetings · agenda_items<br/>users · saved_items · signups · rate_limits")]
            VEC[("pgvector chunks.embedding<br/>vector(1024) · HNSW cosine")]
        end
        subgraph Bedrock["Amazon Bedrock"]
            TITAN["Titan Text Embeddings v2"]
            CLAUDE["Claude (Opus / Sonnet)"]
        end
    end

    subgraph Ingest["⛏️ Ingestion (seed / add-city / daily cron)"]
        SRC["Legistar API<br/>matters + attachments"]
    end

    UI --> SC
    UI -->|"stream question"| API
    UI -->|"save / switch city / digest"| API
    SC -.->|auth| MW
    API -.->|auth| MW

    SC -->|"SQL ranking by interest + district"| REL
    API -->|"1 · embed(question)"| TITAN
    API -->|"2 · embedding <=> query (HNSW)"| VEC
    API -->|"3 · STREAM answer w/ citations"| CLAUDE

    SRC --> EXTRACT["Claude: structured extraction<br/>(summary · who · district · category)"]
    EXTRACT --> CLAUDE
    EXTRACT -->|"upsert items + attachments"| REL
    EXTRACT -->|"chunk → embed"| TITAN
    TITAN -->|"store vectors"| VEC
```

## Request flows

**Front page (read).** A Server Component calls `getFeed()`, which ranks `agenda_items`
in Aurora: `+2.0` interest-category match, `+1.5` district match, recency, and a penalty
for procedural items — explainable, shown to the reader as a "why this surfaced" line.

**Ask the Desk (streaming RAG).** `/api/ask` → embed the question with **Titan** → HNSW
`embedding <=> query` over `chunks` → **stream** Claude's answer as NDJSON (sources first,
then token deltas) with inline `[n]` footnote citations. Per-IP rate limited.

**Ingestion (write).** Legistar matter → Claude extracts structured fields + infers the
council district → rows upserted (idempotent on `(city, external_id)`) → real **document
attachments** fetched and stored → text chunked, embedded with Titan, written to the
`vector` column.

**Multi-city + accounts.** The "current city" is resolved per-request from the user's
choice (cookie, or Aurora `users.prefs` when signed in via Clerk). `add-city` probes
Legistar for a typed city and ingests a first batch live; a daily **Vercel Cron** refreshes
every loaded city.

## Deployment notes

- **Connection:** Aurora is wire-compatible Postgres; the same `DATABASE_URL` drives local
  dev and prod.
- **AI:** `LLM_PROVIDER` / `EMBEDDINGS_PROVIDER` select `bedrock` (default), `anthropic`,
  or `mock` (offline dev) — no application-code changes.
- **Auth:** Clerk middleware at `src/middleware.ts`; all routes public, sessions attached.
- **Cost protection:** Aurora-backed per-IP rate limiting on the Bedrock-calling endpoints.
