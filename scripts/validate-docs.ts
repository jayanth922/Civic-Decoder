/**
 * One-time cleanup: verify every stored document link actually returns a real
 * PDF (not a Granicus "invalid parameters" HTML error page), and drop the ones
 * that don't. Keeps "Documents on file" 100% openable.
 *
 *   npm run validate:docs
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });
import { sql } from "../src/db";

interface Doc {
  name: string;
  url: string;
}

async function isRealPdf(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Range: "bytes=0-1023" }, // only need the header bytes
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return false;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (ct.includes("pdf")) {
      // Confirm the body actually starts with the PDF magic number.
      const buf = new Uint8Array(await res.arrayBuffer());
      return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44; // %PD
    }
    return false;
  } catch {
    return false;
  }
}

async function main() {
  const rows = await sql<{ id: number; attachments: Doc[] }[]>`
    SELECT id, attachments FROM agenda_items
    WHERE jsonb_array_length(attachments) > 0
  `;
  console.log(`Checking documents on ${rows.length} items…`);

  // Validate every unique URL once (with small concurrency).
  const urls = [...new Set(rows.flatMap((r) => r.attachments.map((d) => d.url)))];
  const valid = new Map<string, boolean>();
  let i = 0;
  let dropped = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (i < urls.length) {
        const u = urls[i++];
        valid.set(u, await isRealPdf(u));
      }
    }),
  );

  for (const r of rows) {
    const kept = r.attachments.filter((d) => valid.get(d.url));
    if (kept.length !== r.attachments.length) {
      dropped += r.attachments.length - kept.length;
      await sql`UPDATE agenda_items SET attachments = ${JSON.stringify(kept)}::jsonb WHERE id = ${r.id}`;
    }
  }

  const ok = [...valid.values()].filter(Boolean).length;
  console.log(
    `Checked ${urls.length} unique links: ${ok} valid PDFs, ${urls.length - ok} invalid. Removed ${dropped} bad links.`,
  );
  await sql.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
