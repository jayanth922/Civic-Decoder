import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { sql } from "@/db";

export const runtime = "nodejs";

/** Save or unsave a story for the signed-in user. */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Sign in to save stories." }, { status: 401 });
  }
  const { agendaItemId, action } = (await req.json()) as {
    agendaItemId?: number;
    action?: "save" | "unsave";
  };
  if (!agendaItemId) {
    return NextResponse.json({ error: "Missing item." }, { status: 400 });
  }

  try {
    if (action === "unsave") {
      await sql`
        DELETE FROM saved_items
        WHERE user_external_id = ${userId} AND agenda_item_id = ${agendaItemId}
      `;
      return NextResponse.json({ saved: false });
    }
    await sql`
      INSERT INTO saved_items (user_external_id, agenda_item_id)
      VALUES (${userId}, ${agendaItemId})
      ON CONFLICT (user_external_id, agenda_item_id) DO NOTHING
    `;
    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ error: "Couldn't update." }, { status: 500 });
  }
}
