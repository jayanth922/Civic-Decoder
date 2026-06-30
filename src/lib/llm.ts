import {
  BedrockRuntimeClient,
  InvokeModelCommand,
  InvokeModelWithResponseStreamCommand,
} from "@aws-sdk/client-bedrock-runtime";
import Anthropic from "@anthropic-ai/sdk";

/**
 * Claude access with two interchangeable backends:
 *   - LLM_PROVIDER=bedrock (default): Claude on Amazon Bedrock — everything in AWS.
 *   - LLM_PROVIDER=anthropic: the Anthropic API directly (fallback if Bedrock
 *     model access is still pending approval).
 *
 * Model ids:
 *   Bedrock   -> us.anthropic.claude-sonnet-4-6-v1:0  (or ...opus-4-8...)
 *   Anthropic -> claude-sonnet-4-6                     (or claude-opus-4-8)
 */

// Read env lazily (at call time): ES import hoisting means module-scope reads
// can run before dotenv loads .env.local in standalone scripts.
const provider = () => process.env.LLM_PROVIDER ?? "bedrock";
const region = () => process.env.AWS_REGION ?? "us-east-1";
// Sonnet by default for ingest throughput/cost; override to Opus for quality.
const bedrockModel = () =>
  process.env.BEDROCK_LLM_MODEL ?? "us.anthropic.claude-sonnet-4-6";
const anthropicModel = () =>
  process.env.ANTHROPIC_LLM_MODEL ?? "claude-sonnet-4-6";

let bedrock: BedrockRuntimeClient | null = null;
let anthropic: Anthropic | null = null;

function bedrockClient() {
  if (!bedrock) bedrock = new BedrockRuntimeClient({ region: region() });
  return bedrock;
}
function anthropicClient() {
  if (!anthropic)
    anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return anthropic;
}

export interface CompleteOptions {
  system?: string;
  maxTokens?: number;
  temperature?: number;
}

/** Single-shot completion. Returns the assistant text. */
/**
 * Offline stub for local dev / CI (LLM_PROVIDER=mock). For extraction prompts it
 * returns valid JSON so the ingest pipeline runs end-to-end with no credentials;
 * for Q&A it echoes a grounded-sounding placeholder. NOT for the real demo.
 */
const MOCK_RULES: { cat: string; re: RegExp; who: string }[] = [
  { cat: "housing", re: /\b(tenant|evict|rent|housing|affordable|homeless|landlord)\b/i, who: "Renters and housing-insecure residents." },
  { cat: "transit", re: /\b(bart|vta|transit|bike|bicycle|lane|speed limit|road|traffic|street|pedestrian|parking)\b/i, who: "Drivers, cyclists, and transit riders." },
  { cat: "parks", re: /\b(park|creek|flood|levee|trail|habitat|tree|green)\b/i, who: "Nearby neighborhoods and park users." },
  { cat: "safety", re: /\b(police|surveillance|license plate|public safety|crime|fire)\b/i, who: "Residents concerned with policing and privacy." },
  { cat: "taxes", re: /\b(budget|tax|assessment|appropriation|fee|wage|fund)\b/i, who: "Taxpayers and city budget watchers." },
  { cat: "schools", re: /\b(school|youth|after-school|student|tutoring|education)\b/i, who: "Families, students, and youth." },
  { cat: "business", re: /\b(business|permit|improvement district|retail|commercial|downtown association)\b/i, who: "Local businesses and property owners." },
];

function completeMock(prompt: string): string {
  if (/Return ONLY a JSON object/i.test(prompt)) {
    const title =
      prompt.match(/TITLE:\s*(.+)/)?.[1]?.replace(/^\d+[-:]\s*/, "").slice(0, 70).trim() ??
      "City item";
    const text = prompt.match(/TEXT:\s*([\s\S]+?)\n\nReturn ONLY/)?.[1] ?? "";
    const hay = `${title} ${text}`;
    const rule = MOCK_RULES.find((r) => r.re.test(hay));
    const cat = rule?.cat ?? "other";
    const summary =
      (text.match(/[^.]+\.[^.]*\./)?.[0] ?? text.slice(0, 220)).trim() ||
      "Summary unavailable without a configured model.";
    const areas = Array.from(
      new Set((hay.match(/\bD(?:istrict)?\s?\d{1,2}\b/gi) ?? []).map((m) =>
        m.replace(/istrict\s?/i, "").replace(/\s/g, "").toUpperCase(),
      )),
    );
    return JSON.stringify({
      plainTitle: title,
      plainSummary: `[mock] ${summary}`,
      whoAffected: rule?.who ?? "Local residents.",
      affectedAreas: areas,
      actionItems: ["Attend or comment at the relevant City Council meeting."],
      status: "scheduled",
      category: cat,
      topics: [cat],
      councilDistrict: areas[0] ? Number(areas[0].replace(/\D/g, "")) || null : null,
    });
  }
  return "[mock answer] Configure LLM_PROVIDER=bedrock (or anthropic) for a real, source-grounded answer. The retrieved city records below are the genuine pgvector matches for your question.";
}

export async function complete(
  prompt: string,
  opts: CompleteOptions = {},
): Promise<string> {
  const { system, maxTokens = 1500, temperature = 0.2 } = opts;
  const p = provider();

  if (p === "mock") return completeMock(prompt);

  if (p === "anthropic") {
    const msg = await anthropicClient().messages.create({
      model: anthropicModel(),
      max_tokens: maxTokens,
      temperature,
      system,
      messages: [{ role: "user", content: prompt }],
    });
    return msg.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
  }

  const command = new InvokeModelCommand({
    modelId: bedrockModel(),
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: maxTokens,
      temperature,
      ...(system ? { system } : {}),
      messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
    }),
  });
  const res = await bedrockClient().send(command);
  const parsed = JSON.parse(new TextDecoder().decode(res.body));
  return (parsed.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("");
}

/**
 * Streaming completion — yields text deltas as they arrive. Backs the live
 * "type-out" answer in the Ask UI. Same provider switch as `complete`.
 */
export async function* completeStream(
  prompt: string,
  opts: CompleteOptions = {},
): AsyncGenerator<string> {
  const { system, maxTokens = 700, temperature = 0.1 } = opts;
  const p = provider();

  if (p === "mock") {
    for (const piece of completeMock(prompt).split(/(\s+)/)) {
      if (piece) yield piece;
      await new Promise((r) => setTimeout(r, 12));
    }
    return;
  }

  if (p === "anthropic") {
    const stream = anthropicClient().messages.stream({
      model: anthropicModel(),
      max_tokens: maxTokens,
      temperature,
      system,
      messages: [{ role: "user", content: prompt }],
    });
    for await (const ev of stream) {
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
        yield ev.delta.text;
      }
    }
    return;
  }

  // Bedrock streaming
  const command = new InvokeModelWithResponseStreamCommand({
    modelId: bedrockModel(),
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: maxTokens,
      temperature,
      ...(system ? { system } : {}),
      messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
    }),
  });
  const res = await bedrockClient().send(command);
  for await (const event of res.body ?? []) {
    const bytes = event.chunk?.bytes;
    if (!bytes) continue;
    const decoded = JSON.parse(new TextDecoder().decode(bytes));
    if (
      decoded.type === "content_block_delta" &&
      decoded.delta?.type === "text_delta"
    ) {
      yield decoded.delta.text as string;
    }
  }
}

/** Ask for JSON and parse it, tolerating ```json fences. */
export async function completeJSON<T>(
  prompt: string,
  opts: CompleteOptions = {},
): Promise<T> {
  const raw = await complete(prompt, { temperature: 0, ...opts });
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const json = start >= 0 && end >= 0 ? cleaned.slice(start, end + 1) : cleaned;
  return JSON.parse(json) as T;
}
