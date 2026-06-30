# Cloud Setup — Aurora + Bedrock + Vercel

This takes Civic Decoder from the offline mock to the real **Zero Stack**. Do step 0 first —
Bedrock model access can take a little while to approve.

## 0. Request Bedrock model access (do this first)

In the **AWS Console → Bedrock → Model access**, enable:
- **Anthropic Claude** (Sonnet 4.6 and/or Opus 4.8)
- **Amazon Titan Text Embeddings V2**

Pick a region that has them (e.g. `us-east-1`). This is the only step with a wait.

> Fallback if approval lags: set `LLM_PROVIDER=anthropic` + `ANTHROPIC_API_KEY` to use the
> Anthropic API directly. Embeddings can stay on Titan, or set `EMBEDDINGS_PROVIDER=openai`.

## 1. Provision Amazon Aurora PostgreSQL

**Recommended (Vercel-native):** Vercel Dashboard → **Storage / Marketplace → AWS →
Amazon Aurora PostgreSQL**. This wires up OIDC → IAM temporary credentials (no static DB
secrets) and gives you a connection string.

**Or via AWS Console:** create an **Aurora PostgreSQL Serverless v2** cluster (engine ≥ 15),
make it reachable from your deploy environment, and grab the writer endpoint.

Then enable pgvector (the app's `db:setup` also does this, but it's good to confirm):

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

## 2. Configure environment

Copy `.env.example` → `.env.local` (local) and set the same vars in Vercel project settings:

```bash
DATABASE_URL=postgres://<user>:<pass>@<aurora-endpoint>:5432/<db>
LLM_PROVIDER=bedrock
EMBEDDINGS_PROVIDER=bedrock
AWS_REGION=us-east-1
BEDROCK_LLM_MODEL=us.anthropic.claude-sonnet-4-6
BEDROCK_EMBEDDINGS_MODEL=amazon.titan-embed-text-v2:0

# Auth (Clerk) — create an app at dashboard.clerk.com
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
CLERK_SECRET_KEY=sk_...

# Cron secret (any random string; Vercel Cron sends it as a Bearer token)
CRON_SECRET=<random>
```

AWS credentials come from the standard chain: locally from your `~/.aws` profile or
`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`; on Vercel set a scoped IAM key with only
`bedrock:InvokeModel`. **Don't put root keys in Vercel.**

## 3. Create schema + load live data

```bash
npm install
npm run db:setup                 # CREATE EXTENSION vector + apply migrations
npm run seed                     # live San Leandro data (Claude-decoded, Titan-embedded)
# any other Legistar city:
npm run seed -- --client=stockton --limit=45
```

Verify it landed in Aurora (this query is also your "proof of database usage" screenshot):

```sql
SELECT count(*) FROM agenda_items;
SELECT count(*) FROM chunks WHERE embedding IS NOT NULL;
-- pgvector retrieval in action:
SELECT id, left(content, 60)
FROM chunks
ORDER BY embedding <=> (SELECT embedding FROM chunks LIMIT 1)
LIMIT 5;
```

## 4. Deploy to Vercel

```bash
npm i -g vercel
vercel link
vercel --prod
```

Set the env vars from step 2 in the Vercel project (Production). Run the **seed once** against
Aurora (locally with prod `DATABASE_URL`, or as a one-off job) so the deployed app has data.

## 5. Submission checklist (H0)

- [ ] Published **Vercel URL** + **Vercel Team ID**
- [ ] **Demo video < 3 min** — say "Amazon Aurora PostgreSQL"; show the feed, an item, and a
      cited Ask answer
- [ ] **Architecture diagram** — screenshot [ARCHITECTURE.md](./ARCHITECTURE.md) (renders on GitHub)
- [ ] **Aurora-usage screenshot** — RDS console + the pgvector query above
- [ ] Text description naming the database = **Aurora PostgreSQL**
- [ ] Bonus: publish a build post with **#H0Hackathon** (draft in [BLOG.md](./BLOG.md))

## Troubleshooting

- **`Could not load credentials`** during seed → AWS creds/region not set, or use `mock`.
- **`type "vector" does not exist`** → run `CREATE EXTENSION vector;` (needs rds_superuser).
- **Build can't find DATABASE_URL** → it shouldn't; the DB client is lazy. Only runtime needs it.
- **Slow/empty Ask** → confirm `chunks.embedding` is populated and the HNSW index exists.
