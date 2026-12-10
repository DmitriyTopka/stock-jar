import { NextResponse } from "next/server";
import { freshJarStats } from "@/lib/jarStats";

export const dynamic = "force-dynamic";

// Headline numbers for the front page. Real jars only; test jars are excluded.
export async function GET() {
  try {
    const s = await freshJarStats();
    return NextResponse.json(
      { realJars: s.realJars, realPeople: s.realPeople, realUSD: s.realUSD, opened: s.opened, refundedJars: s.refundedJars, at: s.at },
      { headers: { "cache-control": "public, s-maxage=30, stale-while-revalidate=60" } },
    );
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
}
