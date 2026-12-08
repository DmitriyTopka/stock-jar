import { NextResponse } from "next/server";
import { jarLog } from "@/lib/jarLog";
import { basenames, DEMO_JARS, readJar, stockMeta, TEST_JARS } from "@/lib/jarServer";

export const dynamic = "force-dynamic";

// The jar page's history (title, who put in what, who got their part back),
// read from the chain on the server (see lib/jarLog.ts for why), plus the
// Basenames of everyone involved and the stock's price and logo, so the page
// can say "sirenamc.base.eth put in $1.00 of Apple" instead of raw hex.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  try {
    const log = await jarLog(BigInt(id));
    const jar = log.title === null ? null : await readJar(BigInt(id));
    const meta = jar ? await stockMeta(jar.token) : null;
    const names = jar ? await basenames([jar.recipient, jar.creator, ...log.owners.map((o) => o.who)]) : {};
    return NextResponse.json(
      { ...log, names, priceUSD: meta?.priceUSD ?? null, logo: meta?.logo ?? null, test: TEST_JARS.has(id), demo: DEMO_JARS.has(id) },
      { headers: { "cache-control": "public, s-maxage=10, stale-while-revalidate=30" } },
    );
  } catch {
    return NextResponse.json({ error: "Could not read the jar's history right now. Try again in a minute." }, { status: 502 });
  }
}
