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
const MAX_ENTRIES = 1_000;
const MAX_TEXT = 280;

async function windowLogs(id: string, start: bigint, end: bigint): Promise<RawLog[]> {
  try {
    return await rpc<RawLog[]>("eth_getLogs", [{
      address: JAR_ADDRESS,
      topics: [null, pad(toHex(BigInt(id)), { size: 32 })],
      fromBlock: "0x" + start.toString(16),
      toBlock: "0x" + end.toString(16),
    }]);
  } catch (e) {
    if (end - start < MIN_SPLIT) throw e;
    const mid = start + (end - start) / 2n;
    return [...(await windowLogs(id, start, mid)), ...(await windowLogs(id, mid + 1n, end))];
  }
}

const settledWindow = unstable_cache(
  async (id: string, start: string) => windowLogs(id, BigInt(start), BigInt(start) + WINDOW - 1n),
  ["stockjar-window-v2", JAR_ADDRESS],
  { revalidate: false },
);

async function allLogs(id: string): Promise<RawLog[]> {
  const head = BigInt(await rpc<Hex>("eth_blockNumber", []));
  const starts: bigint[] = [];
  for (let s = JAR_FROM_BLOCK; s <= head; s += WINDOW) starts.push(s);

  const out: RawLog[][] = new Array(starts.length);
  let next = 0;
  async function worker() {
    while (next < starts.length) {
      const i = next++;
      const s = starts[i];
      const end = s + WINDOW - 1n;
      out[i] = end + SETTLED < head ? await settledWindow(id, s.toString()) : await windowLogs(id, s, head);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  return out.flat();
}

export type JarLog = {
  title: string | null;
  entries: { who: string; amount: string; note: string; block: string }[];
  refunded: string[];
};

export async function jarLog(id: bigint): Promise<JarLog> {
  const res: JarLog = { title: null, entries: [], refunded: [] };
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
  // Newest first, and never more than the page can sensibly show.
  res.entries = res.entries.reverse().slice(0, MAX_ENTRIES);
  return res;
}
