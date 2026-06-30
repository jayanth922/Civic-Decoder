import { NextResponse } from "next/server";
import { listCitiesWithCounts } from "@/lib/civic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Directory of cities that currently have data (for the location search). */
export async function GET() {
  try {
    const cities = await listCitiesWithCounts();
    return NextResponse.json({ cities });
  } catch {
    return NextResponse.json({ cities: [] });
  }
}
