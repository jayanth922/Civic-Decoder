import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { sql } from "@/db";

export const runtime = "nodejs";

/** Record a weekly-digest signup. (Send is stubbed — this stores the intent.) */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  const { email, citySlug, interests } = (await req.json()) as {
    email?: string;
    citySlug?: string;
    interests?: string[];
  };
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ ok: false, error: "Enter a valid email." }, { status: 400 });
  }
  try {
    await sql`
      INSERT INTO signups (email, city_slug, interests, user_external_id)
      VALUES (${email}, ${citySlug ?? "san-leandro"}, ${sql.json(interests ?? [])}, ${userId})
      ON CONFLICT (email, city_slug)
      DO UPDATE SET interests = EXCLUDED.interests,
                    user_external_id = COALESCE(EXCLUDED.user_external_id, signups.user_external_id)
    `;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Couldn't save signup." }, { status: 500 });
  }
}
