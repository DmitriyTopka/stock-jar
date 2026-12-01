// Server-side reader for Stock Jar events on Base mainnet.
//
// Base makes about five blocks a second, and public RPCs cap eth_getLogs at a
// block range (publicnode: 50 000, a few hours of chain). Asking the browser to
// scan from the deploy block hits those caps and the 429 rate limit, so the jar
// page asks this server instead. We scan the contract's logs in fixed windows.
// A window that is safely in the past never changes, so it is cached for good
// per jar; only the newest window is fetched on each visit. Each request asks
// only for the one jar's logs (indexed jarId topic), so spam in one jar cannot
// break another jar's page, and a window the RPC refuses is split in half.

import { unstable_cache } from "next/cache";
import { decodeEventLog, pad, toFunctionSelector, toHex, type Hex } from "viem";
import { JAR_ABI, JAR_ADDRESS, JAR_FROM_BLOCK } from "./jar";

const WINDOW = 45_000n;
const SETTLED = 300n; // about a minute of blocks, past which a window is final
const RPCS = ["https://base-rpc.publicnode.com", "https://mainnet.base.org"];

type RawLog = { topics: Hex[]; data: Hex; blockNumber: Hex; transactionHash: Hex };

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  let last: unknown;
  for (const url of RPCS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          cache: "no-store",
        });
        const j = await r.json();
        if (j.error) throw new Error(j.error.message);
        return j.result as T;
      } catch (e) {
        last = e;
      }
    }
  }
  throw last instanceof Error ? last : new Error("RPC failed");
}

const MIN_SPLIT = 2_000n;
const MAX_CALLS = 400; // hard ceiling on eth_getLogs calls for the live part of a page load
const MAX_CALLS_PER_SETTLED = 8; // a cache miss on one past window may cost at most this many
const DAY = 86_400;
const MAX_ENTRIES = 1_000;
const MAX_TEXT = 280;

// Only a "range or result too large" refusal is worth splitting. Rate limits
// and network errors would just multiply into more requests.
const RATE = /rate|429|too many requests|throttl/i;
const TOO_BIG = /block range|range is too|exceed maximum block range|query returned more|response size|too many (logs|results)|10000 results/i;
const isTooBig = (e: unknown) => {
  const m = String((e as Error)?.message ?? "");
  return !RATE.test(m) && TOO_BIG.test(m);
};

type Budget = { calls: number };

async function windowLogs(id: string, start: bigint, end: bigint, budget: Budget): Promise<RawLog[]> {
  if (++budget.calls > MAX_CALLS) throw new Error("Jar history is too large to read right now.");
  try {
    return await rpc<RawLog[]>("eth_getLogs", [{
      address: JAR_ADDRESS,
      topics: [null, pad(toHex(BigInt(id)), { size: 32 })],
      fromBlock: "0x" + start.toString(16),
      toBlock: "0x" + end.toString(16),
    }]);
  } catch (e) {
    if (end - start < MIN_SPLIT || !isTooBig(e)) throw e;
    const mid = start + (end - start) / 2n;
    return [...(await windowLogs(id, start, mid, budget)), ...(await windowLogs(id, mid + 1n, end, budget))];
  }
}

// Settled windows are cached for a day, not forever, so the cache cannot grow
// without bound however many jars get created.
const settledWindow = unstable_cache(
  async (id: string, start: string) => windowLogs(id, BigInt(start), BigInt(start) + WINDOW - 1n, { calls: MAX_CALLS - MAX_CALLS_PER_SETTLED }),
  ["stockjar-window-v3", JAR_ADDRESS],
  { revalidate: DAY },
);

async function allLogs(id: string): Promise<RawLog[]> {
  const head = BigInt(await rpc<Hex>("eth_blockNumber", []));
  const starts: bigint[] = [];
  for (let s = JAR_FROM_BLOCK; s <= head; s += WINDOW) starts.push(s);

  const budget: Budget = { calls: 0 };
  const out: RawLog[][] = new Array(starts.length);
  let next = 0;
  async function worker() {
    while (next < starts.length) {
      const i = next++;
      const s = starts[i];
      const end = s + WINDOW - 1n;
      out[i] = end + SETTLED < head ? await settledWindow(id, s.toString()) : await windowLogs(id, s, head, budget);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return out.flat();
}

export type JarLog = {
  title: string | null;
  entries: { who: string; amount: string; note: string; block: string }[];
  owners: { who: string; amount: string }[];
  refunded: string[];
};

export async function jarLog(id: bigint): Promise<JarLog> {
  const res: JarLog = { title: null, entries: [], owners: [], refunded: [] };
  // Jars are numbered from 1. Skip the scan for ids that do not exist yet, so
  // nobody can make the server scan the chain for made-up jars.
  const count = BigInt(await rpc<Hex>("eth_call", [{ to: JAR_ADDRESS, data: toFunctionSelector("jarCount()") }, "latest"]));
  if (id < 1n || id > count) return res;
  for (const l of await allLogs(id.toString())) {
    let ev;
    try {
      ev = decodeEventLog({ abi: JAR_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] });
    } catch {
      continue;
    }
    const a = ev.args as Record<string, unknown>;
    if (a.jarId !== id) continue;
    if (ev.eventName === "JarCreated") res.title = String(a.title ?? "").slice(0, MAX_TEXT);
    if (ev.eventName === "Contributed") res.entries.push({
      who: a.contributor as string, amount: (a.amount as bigint).toString(),
      note: String(a.note ?? "").slice(0, MAX_TEXT), block: BigInt(l.blockNumber).toString(),
    });
    if (ev.eventName === "Refunded") res.refunded.push((a.contributor as string).toLowerCase());
  }
  // Totals per person over every contribution, so refunds never depend on the
  // capped list below.
  const sum = new Map<string, bigint>();
  for (const e of res.entries) sum.set(e.who.toLowerCase(), (sum.get(e.who.toLowerCase()) ?? 0n) + BigInt(e.amount));
  res.owners = [...sum].map(([who, amount]) => ({ who, amount: amount.toString() }));
  // The visible list: newest first, and never more than the page can show.
  res.entries = res.entries.reverse().slice(0, MAX_ENTRIES);
  return res;
}
