import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

/**
 * Embeddings for pgvector retrieval.
 *
 * Primary: Amazon Titan Text Embeddings v2 on Bedrock (1024 dims) — keeps the
 * whole stack inside AWS (great sponsor story) and matches the `vector(1024)`
 * column in the schema.
 *
 * Fallback: if `EMBEDDINGS_PROVIDER=openai` we call an OpenAI-compatible
 * endpoint. Either way we always return a 1024-dim vector.
 */

// Read env lazily (at call time): ES import hoisting means module-scope reads
// can run before dotenv loads .env.local in standalone scripts.
const provider = () => process.env.EMBEDDINGS_PROVIDER ?? "bedrock";
const titanModel = () =>
  process.env.BEDROCK_EMBEDDINGS_MODEL ?? "amazon.titan-embed-text-v2:0";
const region = () => process.env.AWS_REGION ?? "us-east-1";
export const EMBEDDING_DIMENSIONS = 1024;

let bedrock: BedrockRuntimeClient | null = null;
function bedrockClient() {
  if (!bedrock) bedrock = new BedrockRuntimeClient({ region: region() });
  return bedrock;
}

async function embedBedrock(text: string): Promise<number[]> {
  const command = new InvokeModelCommand({
    modelId: titanModel(),
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      inputText: text.slice(0, 8000),
      dimensions: EMBEDDING_DIMENSIONS,
      normalize: true,
    }),
  });
  const res = await bedrockClient().send(command);
  const parsed = JSON.parse(new TextDecoder().decode(res.body));
  return parsed.embedding as number[];
}

async function embedOpenAI(text: string): Promise<number[]> {
  const res = await fetch(
    `${process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"}/embeddings`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_EMBEDDINGS_MODEL ?? "text-embedding-3-small",
        input: text.slice(0, 8000),
        dimensions: EMBEDDING_DIMENSIONS,
      }),
    },
  );
  if (!res.ok) throw new Error(`OpenAI embeddings failed: ${await res.text()}`);
  const json = await res.json();
  return json.data[0].embedding as number[];
}

/**
 * Deterministic, dependency-free embedding for local dev / CI (EMBEDDINGS_PROVIDER=mock).
 * It hashes word tokens into a 1024-dim bag-of-words vector so semantically
 * overlapping texts land near each other — enough to exercise the full pgvector
 * path without any cloud credentials. NOT for production retrieval quality.
 */
function embedMock(text: string): number[] {
  const v = new Array(EMBEDDING_DIMENSIONS).fill(0);
  for (const tok of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    let h = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    v[Math.abs(h) % EMBEDDING_DIMENSIONS] += 1;
  }
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}

export async function embed(text: string): Promise<number[]> {
  const p = provider();
  if (p === "mock") return embedMock(text);
  return p === "openai" ? embedOpenAI(text) : embedBedrock(text);
}

/** Embed many texts with a small concurrency limit to stay under throttle. */
export async function embedBatch(
  texts: string[],
  concurrency = 4,
): Promise<number[][]> {
  const out: number[][] = new Array(texts.length);
  let i = 0;
  async function worker() {
    while (i < texts.length) {
      const idx = i++;
      out[idx] = await embed(texts[idx]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, texts.length) }, worker),
  );
  return out;
}

/** pgvector literal: `[0.1,0.2,...]`. */
export function toVectorLiteral(v: number[]): string {
  return `[${v.join(",")}]`;
}
