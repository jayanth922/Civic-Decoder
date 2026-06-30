import { extractText, getDocumentProxy } from "unpdf";

/**
 * Download a PDF (e.g. a Legistar staff report) and extract its text, so Claude
 * can decode from the actual document instead of just the agenda title.
 * Bounded and fail-soft: returns "" on any error / non-PDF.
 */
export async function fetchPdfText(
  url: string,
  maxChars = 7000,
): Promise<string> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return "";
    const type = res.headers.get("content-type") ?? "";
    const buf = new Uint8Array(await res.arrayBuffer());
    // Skip huge files and obvious non-PDFs.
    if (buf.byteLength > 15_000_000) return "";
    if (!type.includes("pdf") && buf[0] !== 0x25 /* '%' (%PDF) */) return "";
    const pdf = await getDocumentProxy(buf);
    const { text } = await extractText(pdf, { mergePages: true });
    const merged = Array.isArray(text) ? text.join("\n") : text;
    return merged.replace(/\s+\n/g, "\n").trim().slice(0, maxChars);
  } catch {
    return "";
  }
}
