import { sql } from "@/db";

/**
 * Atomic sliding-window rate limit backed by Aurora. Returns true if allowed.
 * Fails open (returns true) if the limiter itself errors — availability over
 * strictness for a civic reader.
 */
export async function rateLimit(
  key: string,
  max: number,
  windowSec: number,
): Promise<boolean> {
  try {
    const win = `${windowSec} seconds`;
    const [row] = await sql<{ count: number }[]>`
      INSERT INTO rate_limits (key, window_start, count)
      VALUES (${key}, now(), 1)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN now() - rate_limits.window_start > ${win}::interval THEN 1
          ELSE rate_limits.count + 1 END,
        window_start = CASE
          WHEN now() - rate_limits.window_start > ${win}::interval THEN now()
          ELSE rate_limits.window_start END
      RETURNING count
    `;
    return row.count <= max;
  } catch {
    return true;
  }
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  return xff?.split(",")[0]?.trim() || "unknown";
}
