// Server-side reader for Stock Jar events on Base mainnet.
//
// Base makes about five blocks a second, and public RPCs cap eth_getLogs at a
// block range (publicnode: 50 000, a few hours of chain). Asking the browser to
// scan from the deploy block hits those caps and the 429 rate limit, so the jar
// page asks this server instead. We scan the contract's logs in fixed windows.
// A window that is safely in the past never changes, so it is cached for good
// and shared by every jar; only the newest window is fetched on each visit.

import { unstable_cache } from "next/cache";
import { decodeEventLog, type Hex } from "viem";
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

async function windowLogs(start: bigint, end: bigint): Promise<RawLog[]> {
  return rpc<RawLog[]>("eth_getLogs", [{
    address: JAR_ADDRESS,
    fromBlock: "0x" + start.toString(16),
    toBlock: "0x" + end.toString(16),
  }]);
}

const settledWindow = unstable_cache(
  async (start: string) => windowLogs(BigInt(start), BigInt(start) + WINDOW - 1n),
  ["stockjar-window-v1", JAR_ADDRESS],
  { revalidate: false },
);

async function allLogs(): Promise<RawLog[]> {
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
      out[i] = end + SETTLED < head ? await settledWindow(s.toString()) : await windowLogs(s, head);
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
  for (const l of await allLogs()) {
    let ev;
    try {
      ev = decodeEventLog({ abi: JAR_ABI, data: l.data, topics: l.topics as [Hex, ...Hex[]] });
    } catch {
      continue;
    }
    const a = ev.args as Record<string, unknown>;
    if (a.jarId !== id) continue;
    if (ev.eventName === "JarCreated") res.title = a.title as string;
    if (ev.eventName === "Contributed") res.entries.push({
      who: a.contributor as string, amount: (a.amount as bigint).toString(),
      note: (a.note as string) ?? "", block: BigInt(l.blockNumber).toString(),
    });
    if (ev.eventName === "Refunded") res.refunded.push((a.contributor as string).toLowerCase());
  }
  res.entries.reverse();
  return res;
}
