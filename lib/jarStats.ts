// Live numbers for the front page and /proof, read from the chain. Test jars
// (see TEST_JARS) are listed but never counted.

import { unstable_cache } from "next/cache";
import { jarLog } from "./jarLog";
import { BUILDER_WALLETS, DEMO_JARS, jarCount, readJar, stockMeta, TEST_JARS, usd, type JarData } from "./jarServer";

export type JarRow = JarData & {
  title: string;
  people: number;
  refunds: number;
  totalUSD: number | null;
  ticker: string | null;
  test: boolean;
  demo: boolean;
  outsideUSD: number;
};

export type Stats = {
  rows: JarRow[];
  realJars: number;
  realPeople: number;
  realUSD: number;
  opened: number;
  refundedJars: number;
  at: string;
};

async function compute(): Promise<Stats> {
  const n = await jarCount();
  const rows: JarRow[] = [];
  for (let i = 1; i <= Math.min(n, 200); i++) {
    const id = BigInt(i);
    const jar = await readJar(id);
    if (!jar) continue;
    const log = await jarLog(id);
    const meta = await stockMeta(jar.token);
    rows.push({
      ...jar,
      title: log.title ?? `Jar #${i}`,
      people: log.owners.length,
      refunds: log.refunded.length,
      totalUSD: usd(log.owners.reduce((s, o) => s + BigInt(o.amount), 0n), meta.priceUSD),
      ticker: meta.ticker,
      test: TEST_JARS.has(String(i)),
      demo: DEMO_JARS.has(String(i)),
      outsideUSD: usd(log.owners.filter((o) => !BUILDER_WALLETS.has(o.who.toLowerCase())).reduce((s, o) => s + BigInt(o.amount), 0n), meta.priceUSD) ?? 0,
    });
  }
  const real = rows.filter((r) => !r.test && !r.demo);
  const demo = rows.filter((r) => r.demo);
  const people = new Set<string>();
  // Count distinct wallets across real jars, not per-jar sums.
  for (const r of real) {
    const log = await jarLog(BigInt(r.id));
    for (const o of log.owners) people.add(o.who.toLowerCase());
  }
  for (const r of demo) {
    const log = await jarLog(BigInt(r.id));
    for (const o of log.owners) if (!BUILDER_WALLETS.has(o.who.toLowerCase())) people.add(o.who.toLowerCase());
  }
  return {
    rows: rows.reverse(),
    realJars: real.length,
    realPeople: people.size,
    realUSD: real.reduce((s, r) => s + (r.totalUSD ?? 0), 0) + demo.reduce((s, r) => s + r.outsideUSD, 0),
    opened: real.filter((r) => r.state === 1).length,
    refundedJars: real.filter((r) => r.state === 2).length,
    at: new Date().toISOString(),
  };
}

export const jarStats = unstable_cache(compute, ["jar-stats-v2"], { revalidate: 60 });

// The cache serves the old copy first and refreshes in the background, so after
// a quiet hour the first visitor saw numbers hours old (08.12: "Read at 7:38"
// at 15:00 UTC). For /proof, read the chain again when the copy is over five
// minutes old, and fall back to the old copy only if that read fails.
// One forced read at a time per server instance, and at most one a minute, so
// a burst of visits cannot multiply RPC calls.
const FRESH_MS = 5 * 60_000;
let inflight: Promise<Stats> | null = null;
let last: { at: number; stats: Stats } | null = null;
export async function freshJarStats(): Promise<Stats> {
  const s = await jarStats();
  if (Date.now() - Date.parse(s.at) < FRESH_MS) return s;
  if (last && Date.now() - last.at < 60_000) return last.stats;
  inflight ??= compute()
    .then((r) => { last = { at: Date.now(), stats: r }; return r; })
    .finally(() => { inflight = null; });
  return inflight.catch(() => { last = { at: Date.now(), stats: s }; return s; });
}
