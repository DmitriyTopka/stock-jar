import { NextResponse } from "next/server";
import { jarLog } from "@/lib/jarLog";

export const dynamic = "force-dynamic";

// The jar page's history (title, who put in what, who got their part back),
// read from the chain on the server. See lib/jarLog.ts for why.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  try {
    return NextResponse.json(await jarLog(BigInt(id)), {
      headers: { "cache-control": "public, s-maxage=10, stale-while-revalidate=30" },
    });
  } catch {
    return NextResponse.json({ error: "Could not read the jar's history right now. Try again in a minute." }, { status: 502 });
  }
}
