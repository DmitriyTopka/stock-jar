// Server-only reads for Stock Jar on Base mainnet: the jar itself, Basenames
// for addresses, and the stock's price and logo. Used by the jar API, the link
// preview image and the /proof page, so every number a visitor or a judge sees
// comes from the chain or a public price feed at request time.

import { unstable_cache } from "next/cache";
import { createPublicClient, fallback, http, namehash, parseAbi } from "viem";
import { base } from "viem/chains";
import { JAR_ABI, JAR_ADDRESS, stockByAddress } from "./jar";

export const pub = createPublicClient({
  chain: base,
  transport: fallback([http("https://base-rpc.publicnode.com"), http("https://mainnet.base.org")]),
});

// Jars that Dima made himself to test the live path. They stay visible, but
// they are labelled and never counted as real use.
export const TEST_JARS = new Set<string>(["1", "2", "3", "4"]);

// The demo jar (08.12): made by the builder so a visitor or judge can try a real
// chip-in. The jar itself is not counted, and neither are the builder's own
// parts; a chip-in from any other wallet is real use and is counted.
export const DEMO_JARS = new Set<string>(["5", "6"]); // 6 is the one linked, back from Dec 28
export const BUILDER_WALLETS = new Set<string>([
  "0xea532881cf100cce0668da7f44933a140d80da07", // deployer
  "0x6221a329003378e65fb475213d1e5f2a1109e211", // sirenamc.base.eth
]);

export type JarData = {
  id: string;
  token: string;
  recipient: string;
  creator: string;
  unlockAt: number;
  expiresAt: number;
  cap: string;
  total: string;
  state: number;
};

export async function jarCount(): Promise<number> {
  return Number(await pub.readContract({ address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "jarCount" }));
}

export async function readJar(id: bigint): Promise<JarData | null> {
  const r = (await pub.readContract({
    address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "jars", args: [id],
  })) as readonly unknown[];
  if ((r[0] as string) === "0x0000000000000000000000000000000000000000") return null;
  return {
    id: id.toString(),
    token: r[0] as string, recipient: r[1] as string, creator: r[2] as string,
    unlockAt: Number(r[3]), expiresAt: Number(r[4]),
    cap: String(r[5]), total: String(r[6]), state: Number(r[7]),
  };
}

// Basenames live on Base's L2 resolver. Reverse record for an address is
// "<addr>.80002105.reverse" (0x80000000 | 8453), the same lookup OnchainKit does.
const L2_RESOLVER = "0xC6d566A56A1aFf6508b41f6c90ff131615583BCD";
const NAME_ABI = parseAbi(["function name(bytes32) view returns (string)"]);

const nameOf = unstable_cache(
  async (addr: string): Promise<string> => {
    try {
      const node = namehash(`${addr.toLowerCase().slice(2)}.80002105.reverse`);
      const n = (await pub.readContract({ address: L2_RESOLVER, abi: NAME_ABI, functionName: "name", args: [node] })) as string;
      return /^[a-z0-9-]{1,63}\.base\.eth$/i.test(n) ? n : "";
    } catch {
      return "";
    }
  },
  ["basename-v1"],
  { revalidate: 3600 },
);

export async function basenames(addrs: string[]): Promise<Record<string, string>> {
  const uniq = [...new Set(addrs.map((a) => a.toLowerCase()))].slice(0, 200);
  const out: Record<string, string> = {};
  await Promise.all(uniq.map(async (a) => { const n = await nameOf(a); if (n) out[a] = n; }));
  return out;
}

const stockMetaCached = unstable_cache(
  async (address: string): Promise<{ priceUSD: number | null; logo: string | null }> => {
    try {
      const d = await fetch(`https://li.quest/v1/token?chain=8453&token=${address}`, { cache: "no-store" }).then((r) => r.json());
      const p = Number(d?.priceUSD);
      return { priceUSD: p > 0.01 ? p : null, logo: typeof d?.logoURI === "string" ? d.logoURI : null };
    } catch {
      return { priceUSD: null, logo: null };
    }
  },
  ["stock-meta-v1"],
  { revalidate: 60 },
);

export async function stockMeta(token: string) {
  const s = stockByAddress(token);
  if (!s) return { ticker: null, label: null, priceUSD: null, logo: null };
  const m = await stockMetaCached(s.address);
  return { ticker: s.ticker, label: s.label, ...m };
}

export const usd = (raw: string | bigint, price: number | null) =>
  price == null ? null : (Number(BigInt(raw)) / 1e8) * price;

export const fmtUsd = (v: number | null) =>
  v == null ? "" : v < 0.995 ? `$${v.toFixed(2)}` : `$${v.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;

export const fmtDate = (t: number) =>
  new Date(t * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
