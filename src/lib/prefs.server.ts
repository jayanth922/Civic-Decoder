import "server-only";
import { cookies } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { sql } from "@/db";
import { DEFAULT_CITY_SLUG } from "./city";
import { DEFAULT_PREFS, PREFS_COOKIE, type Prefs } from "./prefs";

function normalize(p: Partial<Prefs> | null | undefined): Prefs | null {
  if (!p) return null;
  return {
    citySlug: p.citySlug ?? DEFAULT_PREFS.citySlug,
    district: p.district ?? null,
    interests: Array.isArray(p.interests) ? p.interests : [],
  };
}

/** Which city the visitor is reading — anonymous-friendly, stored in a cookie. */
async function cookieCitySlug(): Promise<string | null> {
  const store = await cookies();
  const raw = store.get(PREFS_COOKIE)?.value;
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as Partial<Prefs>).citySlug ?? null;
  } catch {
    return null;
  }
}

/**
 * Personalization ("your edition" = beats + district) is **login-only**.
 *   - Signed in  → synced prefs from Aurora (`users.prefs`).
 *   - Anonymous  → the chosen city only, with NO personalization (general edition).
 * City selection stays open to everyone (browsing/adding cities needs no account).
 */
export async function getPrefs(): Promise<Prefs> {
  const city = (await cookieCitySlug()) ?? DEFAULT_CITY_SLUG;
  try {
    const { userId } = await auth();
    if (userId) {
      const [row] = await sql<{ prefs: Partial<Prefs> | null }[]>`
        SELECT prefs FROM users WHERE external_auth_id = ${userId} LIMIT 1
      `;
      const dbPrefs = normalize(row?.prefs);
      if (dbPrefs) return dbPrefs;
      // Signed in but hasn't set an edition yet → general, on their chosen city.
      return { citySlug: city, district: null, interests: [] };
    }
  } catch {
    /* fall through to anonymous */
  }
  // Anonymous: general edition (no beats/district).
  return { citySlug: city, district: null, interests: [] };
}
