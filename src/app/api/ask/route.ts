import { NextRequest } from "next/server";
import { searchChunks } from "@/lib/civic";
import { completeStream } from "@/lib/llm";
import { rateLimit, clientIp } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 30;

const SYSTEM = `You are Civic Decoder, a neutral assistant that answers residents' questions about their local city government using ONLY the provided agenda excerpts. Rules:
- Answer in plain language a resident understands.
- Ground every claim in the excerpts. Cite sources inline as [1], [2] matching the numbered sources.
- If the excerpts do not contain the answer, say "I don't see anything about that in the current city records" — do not guess.
- Be politically neutral. Never tell someone how to vote or what opinion to hold.
- Keep it concise (3-6 sentences).`;

/**
 * Streaming RAG endpoint. Emits newline-delimited JSON:
 *   {"type":"sources","sources":[...]}      (once, first)
 *   {"type":"delta","text":"..."}           (many, as the answer streams)
 *   {"type":"done"}                         (once, last)
 * Optional `agendaItemId` scopes retrieval to a single item (per-item Ask).
 */
export async function POST(req: NextRequest) {
  const { citySlug, question, agendaItemId } = (await req.json()) as {
    citySlug?: string;
    question?: string;
    agendaItemId?: number | null;
  };

  if (!question?.trim()) {
    return new Response(JSON.stringify({ error: "Missing question" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (!(await rateLimit(`ask:${clientIp(req)}`, 20, 60))) {
    return new Response(
      JSON.stringify({ error: "Too many questions — give it a minute." }),
      { status: 429, headers: { "Content-Type": "application/json" } },
    );
  }
  const city = citySlug ?? "san-jose";
  const enc = new TextEncoder();
  const line = (obj: unknown) => enc.encode(JSON.stringify(obj) + "\n");

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const chunks = await searchChunks(city, question, 6, agendaItemId);

        const seen = new Set<number>();
        const sources = chunks
          .map((c, i) => ({
            n: i + 1,
            agendaItemId: c.agenda_item_id,
            title: c.plain_title ?? c.raw_title ?? "Agenda item",
            sourceUrl: c.source_url,
            distance: Number(c.distance),
          }))
          .filter((s) => {
            if (s.agendaItemId == null) return true;
            if (seen.has(s.agendaItemId)) return false;
            seen.add(s.agendaItemId);
            return true;
          });
        controller.enqueue(line({ type: "sources", sources }));

        if (chunks.length === 0) {
          controller.enqueue(
            line({
              type: "delta",
              text: "I don't see anything about that in the current city records.",
            }),
          );
          controller.enqueue(line({ type: "done" }));
          controller.close();
          return;
        }

        const context = chunks
          .map(
            (c, i) =>
              `[${i + 1}] ${c.plain_title ?? c.raw_title ?? "Agenda item"}\n${c.content}`,
          )
          .join("\n\n");

        for await (const delta of completeStream(
          `Resident question: "${question}"\n\nCity agenda excerpts:\n${context}\n\nAnswer using only these excerpts, citing sources as [n].`,
          { system: SYSTEM, maxTokens: 600, temperature: 0.1 },
        )) {
          controller.enqueue(line({ type: "delta", text: delta }));
        }
        controller.enqueue(line({ type: "done" }));
      } catch (err) {
        console.error("ask error", err);
        controller.enqueue(
          line({ type: "error", text: "Something went wrong answering that." }),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
