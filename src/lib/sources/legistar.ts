import type { RawRecord } from "../ingest";

/**
 * Legistar Web API source.
 *
 * Most US city/county councils (San José, SF, NYC, Chicago, LA, Seattle…) run on
 * Granicus Legistar, which exposes a public read API at:
 *   https://webapi.legistar.com/v1/{client}/...
 *
 * "Matters" are the pieces of legislation/agenda items. We map them into the
 * generic RawRecord the ingest pipeline understands, so swapping cities is just
 * changing the client slug (e.g. "sanjose", "sfgov", "nyc").
 *
 * Docs: https://webapi.legistar.com/Help
 */

interface LegistarMatter {
  MatterId: number;
  MatterGuid?: string;
  MatterFile?: string;
  MatterName?: string;
  MatterTitle?: string;
  MatterTypeName?: string;
  MatterStatusName?: string;
  MatterBodyName?: string;
  MatterIntroDate?: string;
  MatterAgendaDate?: string;
  MatterEnactmentDate?: string;
}

const STATUS_MAP: Record<string, string> = {
  Passed: "passed",
  Adopted: "passed",
  Approved: "passed",
  Failed: "failed",
  Withdrawn: "failed",
  Filed: "informational",
  Received: "informational",
  "In Committee": "scheduled",
  Agenda: "scheduled",
  Draft: "proposed",
};

// Purely procedural matters that carry no citizen-facing substance.
const SKIP_TYPES = new Set([
  "Approval of Council Minutes",
  "Approval of Council Committee Minutes",
  "Final Adoption of Ordinance",
  "Ceremonial Items",
  "Minutes",
]);
// Skip minutes, agenda reviews, ceremonial, and consent boilerplate by title.
const SKIP_TITLE =
  /(\bminutes\b|^(approval of (city )?council|final adoption of ordinances|ceremonial|closed session)|^(review|approve)\b.*\bagenda\b|public record for)/i;

function isSubstantive(m: LegistarMatter): boolean {
  const title = (m.MatterName || m.MatterTitle || "").trim();
  if (!title || title.length < 14) return false;
  if (m.MatterTypeName && SKIP_TYPES.has(m.MatterTypeName)) return false;
  if (SKIP_TITLE.test(title)) return false;
  return true;
}

interface LegistarAttachment {
  MatterAttachmentName?: string;
  MatterAttachmentHyperlink?: string;
}

/** True only if the URL serves a genuine PDF (not a Granicus error page). */
async function isViewablePdf(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      headers: { Range: "bytes=0-1023" },
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return false;
    if (!(res.headers.get("content-type") ?? "").toLowerCase().includes("pdf"))
      return false;
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44; // %PD
  } catch {
    return false;
  }
}

/** Real supporting documents (staff reports, exhibits, resolutions) for a matter. */
export async function fetchAttachments(
  client: string,
  matterId: number,
): Promise<{ name: string; url: string }[]> {
  try {
    const res = await fetch(
      `https://webapi.legistar.com/v1/${client}/matters/${matterId}/attachments`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return [];
    const list = (await res.json()) as LegistarAttachment[];
    const docs = (Array.isArray(list) ? list : [])
      .filter((a) => a.MatterAttachmentHyperlink && a.MatterAttachmentName)
      .map((a) => ({
        name: a.MatterAttachmentName!.trim(),
        url: a.MatterAttachmentHyperlink!.trim(),
      }))
      // Only browser-viewable PDFs — .docx/.xlsx links open as broken downloads.
      .filter((a) => /\.pdf$/i.test(a.url))
      .slice(0, 8);
    // Drop any that don't actually serve a real PDF (Granicus "invalid parameters").
    const checks = await Promise.all(docs.map((d) => isViewablePdf(d.url)));
    return docs.filter((_, i) => checks[i]);
  } catch {
    return [];
  }
}

export async function fetchLegistarMatters(
  client: string,
  limit = 60,
  withAttachments = true,
): Promise<RawRecord[]> {
  // Over-fetch, then filter procedural noise down to `limit` real stories.
  const fetchCount = Math.min(Math.max(limit * 3, 120), 400);
  const base = `https://webapi.legistar.com/v1/${client}/matters`;
  const url = `${base}?$top=${fetchCount}&$orderby=MatterIntroDate desc`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(
      `Legistar fetch failed (${res.status}) for client "${client}". ` +
        `Verify the client slug at https://webapi.legistar.com/v1/${client}/matters`,
    );
  }
  const matters = (await res.json()) as LegistarMatter[];

  const records = matters
    .filter(isSubstantive)
    .slice(0, limit)
    .map((m) => {
      const name = (m.MatterName || "").trim();
      const title = (m.MatterTitle || "").trim();
      const rawTitle = name || title;
      // Richer body for decoding/embedding: name + full title + type + body.
      const rawText = Array.from(
        new Set([name, title, m.MatterTypeName, m.MatterBodyName].filter(Boolean)),
      ).join("\n");
      const date =
        m.MatterAgendaDate || m.MatterIntroDate || m.MatterEnactmentDate;
      return {
        externalId: `matter-${m.MatterId}`,
        matterId: m.MatterId,
        rawTitle: m.MatterFile ? `${m.MatterFile}: ${rawTitle}` : rawTitle,
        rawText: rawText || rawTitle,
        // Legistar's public LegislationDetail page can't be linked by URL
        // reliably (it returns "Invalid parameters" without a portal session),
        // so we don't store one. The validated PDF attachments are the record.
        sourceUrl: undefined,
        meetingExternalId: m.MatterBodyName
          ? `body-${m.MatterBodyName}`
          : undefined,
        meetingBody: m.MatterBodyName ?? undefined,
        meetingTitle: m.MatterBodyName ?? undefined,
        meetingDate: date ?? undefined,
        status: m.MatterStatusName
          ? (STATUS_MAP[m.MatterStatusName] ?? "informational")
          : undefined,
        decidedAt: m.MatterEnactmentDate ?? m.MatterAgendaDate ?? undefined,
        attachments: [] as { name: string; url: string }[],
      } satisfies RawRecord & { matterId: number };
    });

  // Fetch real attachments per matter, with small concurrency.
  if (withAttachments) {
    let i = 0;
    const workers = Array.from({ length: 5 }, async () => {
      while (i < records.length) {
        const r = records[i++];
        r.attachments = await fetchAttachments(client, r.matterId);
      }
    });
    await Promise.all(workers);
  }

  return records;
}
