import { BaseError, ContractFunctionRevertedError } from "viem";
import { JAR_ABI, JAR_ADDRESS } from "@/lib/jar";
import { pub, fmtDate, fmtUsd, basenames } from "@/lib/jarServer";
import { unstable_cache } from "next/cache";
import { freshJarStats, type Stats } from "@/lib/jarStats";
import deployment from "@/lib/stockJarDeployment.json";
import ProofView from "./ProofView";

// Rendered on request, not at build time: a public RPC hitting its rate limit
// during a deploy must not fail the build. The chain reads below are cached for
// 60 seconds, so this costs no more RPC calls than the old 60 s revalidation.
export const dynamic = "force-dynamic";
export const metadata = { title: "Proof · Stock Jar", description: "Every Stock Jar number, read live from Base mainnet." };

const AAPLC = "0xb200000000000000000000C2e324d24d7eEcd1fb";
// On the US Treasury OFAC SDN list (Lazarus Group, Ronin bridge exploit).
const SANCTIONED = "0x098B716B8Aaf21512996dC57EB0615e2383E2f96";
const ORDINARY = "0x000000000000000000000000000000000000dEaD";

// Ask the live contract, right now, whether it would make a jar of real Apple
// stock for a sanctioned wallet and for an ordinary one. Nothing is sent; this
// is a read-only simulation against Base mainnet.
async function checkCreate(recipient: string): Promise<{ ok: boolean; reason: string }> {
  const now = BigInt(Math.floor(Date.now() / 1000));
  try {
    await pub.simulateContract({
      address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "create",
      args: [AAPLC, recipient as `0x${string}`, now + 3600n, now + 7200n, 100000000n, "proof"],
      account: ORDINARY,
    });
    return { ok: true, reason: "accepted" };
  } catch (e) {
    if (e instanceof BaseError) {
      const r = e.walk((x) => x instanceof ContractFunctionRevertedError);
      if (r instanceof ContractFunctionRevertedError) return { ok: false, reason: r.data?.errorName ?? "reverted" };
    }
    return { ok: false, reason: "could not check right now" };
  }
}

const wouldCreate = unstable_cache(checkCreate, ["proof-would-create-v1"], { revalidate: 60 });

const EMPTY: Stats = { rows: [], realJars: 0, realPeople: 0, realUSD: 0, opened: 0, refundedJars: 0, at: new Date(0).toISOString() };

export default async function Proof() {
  const [read, blocked, normal] = await Promise.all([
    freshJarStats().then((s) => s, () => null),
    wouldCreate(SANCTIONED),
    wouldCreate(ORDINARY),
  ]);
  const stats = read ?? EMPTY;
  const names = read ? await basenames(stats.rows.map((r) => r.recipient)).catch(() => ({} as Record<string, string>)) : {};
  const nm = (a: string) => names[a.toLowerCase()] ?? `${a.slice(0, 6)}…${a.slice(-4)}`;
  // Real jars first; until one exists, link our own test jar and say so.
  const firstRefund = stats.rows.find((r) => !r.test && r.state === 2) ?? stats.rows.find((r) => r.state === 2);
  const firstOpen = stats.rows.find((r) => !r.test && r.state === 1) ?? stats.rows.find((r) => r.state === 1);

  // The page reads the chain here, on the server; the text is drawn by a
  // client view so it follows the language picked in the header.
  return (
    <ProofView
      read={!!read}
      stats={{ realJars: stats.realJars, realPeople: stats.realPeople, realUSD: fmtUsd(stats.realUSD) || "$0.00", opened: stats.opened, refundedJars: stats.refundedJars }}
      blocked={blocked}
      normal={normal}
      sanctioned={SANCTIONED.slice(0, 8)}
      firstOpenId={firstOpen?.id ?? null}
      firstRefundId={firstRefund?.id ?? null}
      firstOpenTest={!!firstOpen?.test}
      firstRefundTest={!!firstRefund?.test}
      jarAddress={JAR_ADDRESS ?? ""}
      deployTx={deployment.tx}
      deployBlock={String(deployment.block)}
      rows={stats.rows.map((r) => ({
        id: r.id, title: r.title, test: r.test, demo: r.demo, recipient: nm(r.recipient), ticker: r.ticker,
        opens: fmtDate(r.unlockAt), total: fmtUsd(r.totalUSD) || "-", people: r.people, state: r.state,
      }))}
      readAt={read ? fmtDate(Math.floor(new Date(stats.at).getTime() / 1000)) : null}
    />
  );
}
