# Decoding city hall with Aurora pgvector and Claude

*Draft for the #H0Hackathon bonus. Publish on LinkedIn / dev.to / Medium. Add 2–3 screenshots
(the feed, a cited Ask answer, the RDS console) before posting.*

---

I built **Civic Decoder** for **#H0Hackathon** — the "Hack the Zero Stack" challenge from AWS
and Vercel. The idea is simple and a little uncomfortable: most of us have no idea what our own
city government is about to do, even though it sets our rent, our commute, and our taxes. Local
newsrooms that used to watch city hall have collapsed into **1,800+ "news deserts."** The
records are all public — they're just unreadable.

So Civic Decoder reads them for you.

## What it does

I pointed it at **San Leandro, CA** — a real East Bay city whose local paper has been
hollowed out — and it pulls real council agendas and legislation live from Legistar, then
uses **Claude** to rewrite each item in plain English: what it actually is, *who it
affects*, which neighborhoods, and what you can do about it. The feed is **personalized** —
tell it you care about housing, and the housing items rise to the top, each with an honest
"why you're seeing this" note. It even links the **real staff-report PDFs**. And you can **ask
anything** — "are rents getting capped?" — and get an answer pulled straight from the source
records, with citations.

## The Zero Stack

- **Vercel + Next.js** for the front end and server logic.
- **Amazon Aurora PostgreSQL (Serverless v2)** as the brain — and not just as storage.
- **Amazon Bedrock** for intelligence: **Titan v2** embeddings + **Claude** for reasoning.

The thing I'm happiest about is that **the database does real work.** Two features live inside
Aurora:

1. **Ranking is SQL.** The personalized feed is a single query that boosts items by your
   interests and council district plus recency. It's explainable on purpose — civic tech should
   never feel like a black box.

2. **"Ask anything" is pgvector.** Each civic passage is embedded into a `vector(1024)` column
   with an **HNSW** index. A question becomes a vector, and `embedding <=> query` finds the
   most relevant records by cosine distance — which then ground Claude's cited answer.

```sql
SELECT content, embedding <=> $1 AS distance
FROM chunks
ORDER BY embedding <=> $1
LIMIT 6;
```

When I asked *"are rents going to be capped for tenants?"*, the top hit was the exact
tenant-protection ordinance — no keyword matching, just meaning.

## A nice engineering touch: provider-swappable AI

`LLM_PROVIDER` and `EMBEDDINGS_PROVIDER` switch between **Bedrock**, the **Anthropic API**, and
a **mock** mode — with zero application-code changes. Mock mode gives deterministic embeddings
and stubbed summaries so the entire app (schema → ingest → feed → RAG) runs offline before you
touch the cloud. It made building fast and demos reliable.

## What's next

More cities (most US councils expose a Legistar API, so onboarding a new city is mostly a
config change), email digests, and a "what changed near me this week" notification.

Civic information shouldn't require a law degree or a press pass. Aurora + Bedrock + Vercel made
it a weekend.

*#H0Hackathon · #AWS · #Vercel · #AuroraPostgreSQL · #pgvector*
