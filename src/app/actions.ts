"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { sql } from "@/db";
import {
  PREFS_COOKIE,
  DEFAULT_PREFS,
  type Prefs,
} from "@/lib/prefs";
import { DEFAULT_CITY_SLUG } from "@/lib/city";

async function writePrefs(prefs: Prefs) {
  // Cookie always holds at least the chosen city (anonymous-friendly).
  const store = await cookies();
  store.set(PREFS_COOKIE, JSON.stringify(prefs), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  // Signed in? Sync the full edition to Aurora so it follows the user.
  try {
    const { userId } = await auth();
    if (userId) {
      await sql`
        INSERT INTO users (external_auth_id, prefs)
        VALUES (${userId}, ${JSON.stringify(prefs)}::jsonb)
        ON CONFLICT (external_auth_id) DO UPDATE SET prefs = EXCLUDED.prefs
      `;
    }
  } catch {
    /* cookie already written; sync is best-effort */
  }
}

/** Current effective edition (DB for signed-in users, else cookie city only). */
async function readEffectivePrefs(): Promise<Prefs> {
  const store = await cookies();
  let citySlug = DEFAULT_CITY_SLUG;
  const raw = store.get(PREFS_COOKIE)?.value;
  if (raw) {
    try {
      citySlug = (JSON.parse(raw) as Partial<Prefs>).citySlug ?? citySlug;
    } catch {
      /* ignore */
    }
  }
  try {
    const { userId } = await auth();
    if (userId) {
      const [row] = await sql<{ prefs: Partial<Prefs> | null }[]>`
        SELECT prefs FROM users WHERE external_auth_id = ${userId} LIMIT 1
      `;
      if (row?.prefs) {
        return {
          citySlug: row.prefs.citySlug ?? citySlug,
          district: row.prefs.district ?? null,
          interests: Array.isArray(row.prefs.interests) ? row.prefs.interests : [],
        };
      }
    }
  } catch {
    /* fall through */
  }
  return { ...DEFAULT_PREFS, citySlug };
}

/** Save the signed-in user's edition (beats + district), then go to the feed. */
export async function savePrefs(prefs: Prefs) {
  await writePrefs(prefs);
  redirect("/feed");
}

/** Switch the active city (open to everyone; clears district since it's per-city). */
export async function setCity(slug: string, redirectTo: string = "/feed") {
  const prefs = await readEffectivePrefs();
  await writePrefs({ ...prefs, citySlug: slug, district: null });
  // Only allow internal redirects.
  redirect(redirectTo.startsWith("/") ? redirectTo : "/feed");
}
