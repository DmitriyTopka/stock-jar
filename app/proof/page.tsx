import { BaseError, ContractFunctionRevertedError } from "viem";
import { JAR_ABI, JAR_ADDRESS } from "@/lib/jar";
import { pub, fmtDate, fmtUsd, basenames } from "@/lib/jarServer";
import { unstable_cache } from "next/cache";
import { jarStats, type Stats } from "@/lib/jarStats";
import deployment from "@/lib/stockJarDeployment.json";

// Rendered on request, not at build time: a public RPC hitting its rate limit
// during a deploy must not fail the build. The chain reads below are cached for
// 60 seconds, so this costs no more RPC calls than the old 60 s revalidation.
export const dynamic = "force-dynamic";
export const metadata = { title: "Proof · Stock Jar", description: "Every Stock Jar number, read live from Base mainnet." };

const AAPLC = "0xb200000000000000000000C2e324d24d7eEcd1fb";
// On the US Treasury OFAC SDN list (Lazarus Group, Ronin bridge exploit).
const SANCTIONED = "0x098B716B8Aaf21512996dC57EB0615e2383E2f96";
const ORDINARY = "0x000000000000000000000000000000000000dEaD";
const SCAN = "https://basescan.org";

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

const STATE = ["collecting", "opened", "returned to everyone"];

export default async function Proof() {
  const [read, blocked, normal] = await Promise.all([
    jarStats().then((s) => s, () => null),
    wouldCreate(SANCTIONED),
    wouldCreate(ORDINARY),
  ]);
  const stats = read ?? EMPTY;
  const names = read ? await basenames(stats.rows.map((r) => r.recipient)).catch(() => ({} as Record<string, string>)) : {};
  const nm = (a: string) => names[a.toLowerCase()] ?? `${a.slice(0, 6)}…${a.slice(-4)}`;
  const firstRefund = stats.rows.find((r) => !r.test && r.state === 2);
  const firstOpen = stats.rows.find((r) => !r.test && r.state === 1);

  return (
    <main style={wrap}>
      <h1 style={{ fontSize: 32, margin: "0 0 8px" }}>Proof</h1>
      <p style={lead}>Everything on this page is read from Base mainnet when you load it. Test jars are shown but never counted.</p>
      {!read && <p style={{ ...lead, color: "#fbbf24" }}>The public Base RPC is busy right now, so the jar numbers could not be read. Reload in a minute.</p>}

      <section style={card}>
        <h2 style={h2}>Real use</h2>
        <div style={{ display: "flex", gap: 28, flexWrap: "wrap" }}>
          <Stat big={String(stats.realJars)} small="jars" />
          <Stat big={String(stats.realPeople)} small="wallets chipped in" />
          <Stat big={fmtUsd(stats.realUSD) || "$0.00"} small="put in, at today's price" />
          <Stat big={String(stats.opened)} small="opened" />
          <Stat big={String(stats.refundedJars)} small="returned to everyone" />
        </div>
      </section>

      <section style={card}>
        <h2 style={h2}>What Base asked for (idea 1.4)</h2>
        <ul style={list}>
          <li><b>Create, send, claim.</b> Anyone starts a jar, shares one link, the recipient opens it on the day. {firstOpen ? <a href={`/jar/${firstOpen.id}`}>Opened jar #{firstOpen.id}</a> : "First opening is scheduled; it will be linked here."}</li>
          <li><b>Who owns it before acceptance.</b> Until the jar is opened, every share belongs to the person who put it in (<code>shareOf</code> in the contract).</li>
          <li>
            <b>Ineligible recipient refunds cleanly.</b> Live check on real Apple stock (AAPLc) right now:
            a sanctioned wallet ({SANCTIONED.slice(0, 8)}…, OFAC list) gets <b style={{ color: blocked.ok ? "#f87171" : "var(--green)" }}>{blocked.ok ? "accepted (unexpected)" : blocked.reason}</b>;
            an ordinary wallet gets <b style={{ color: normal.ok ? "var(--green)" : "#f87171" }}>{normal.ok ? "accepted" : normal.reason}</b>.
            The jar asks the stock&apos;s own policy registry, so the rule is Coinbase&apos;s, not ours. If a recipient becomes ineligible later, the jar switches to returns.
          </li>
          <li><b>Expired jar refunds cleanly.</b> If nobody opens it by its last day, anyone can switch the jar to returns, and each share goes back only to whoever put it in. {firstRefund ? <a href={`/jar/${firstRefund.id}`}>Returned jar #{firstRefund.id}</a> : "First live return is scheduled; it will be linked here."}</li>
        </ul>
      </section>

      <section style={card}>
        <h2 style={h2}>The contract</h2>
        <ul style={list}>
          <li>StockJar at <a href={`${SCAN}/address/${JAR_ADDRESS}#code`} target="_blank" rel="noreferrer"><code>{JAR_ADDRESS}</code></a>, source verified on Basescan (exact match) and <a href={`https://repo.sourcify.dev/8453/${JAR_ADDRESS}`} target="_blank" rel="noreferrer">Sourcify</a>.</li>
          <li>Deployed in <a href={`${SCAN}/tx/${deployment.tx}`} target="_blank" rel="noreferrer">block {deployment.block}</a>, during the contest. No owner, no admin, no upgrade proxy.</li>
          <li>Buying with ETH routes through LI.FI and is tagged with our Base Builder Code (ERC-8021).</li>
        </ul>
      </section>

      <h2 style={{ ...h2, marginTop: 8 }}>Every jar</h2>
      {read && stats.rows.length === 0 && <p style={muted}>No jars yet.</p>}
      {stats.rows.map((r) => (
        <a key={r.id} href={`/jar/${r.id}`} style={row}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>#{r.id} {r.title}{r.test ? " · test" : ""}</div>
            <div style={{ ...muted, fontSize: 13 }}>for {nm(r.recipient)} · {r.ticker ?? "unknown token"} · opens {fmtDate(r.unlockAt)}</div>
          </div>
          <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
            <div>{fmtUsd(r.totalUSD) || "-"}</div>
            <div style={{ ...muted, fontSize: 13 }}>{r.people} {r.people === 1 ? "person" : "people"} · {STATE[r.state]}</div>
          </div>
        </a>
      ))}
      {read && <p style={{ ...muted, fontSize: 13, marginTop: 20 }}>Read at {fmtDate(Math.floor(new Date(stats.at).getTime() / 1000))}.</p>}
    </main>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return <div><div style={{ fontSize: 24, fontWeight: 600 }}>{big}</div><div style={{ color: "var(--muted)", fontSize: 13 }}>{small}</div></div>;
}

const wrap: React.CSSProperties = { maxWidth: 720, margin: "0 auto", padding: "28px 16px 56px" };
const muted: React.CSSProperties = { color: "var(--muted)" };
const lead: React.CSSProperties = { color: "var(--muted)", fontSize: 16, lineHeight: 1.6, margin: "0 0 24px" };
const card: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 16, padding: 20, background: "var(--card)", marginBottom: 20 };
const h2: React.CSSProperties = { fontSize: 18, margin: "0 0 14px" };
const list: React.CSSProperties = { margin: 0, paddingLeft: 20, lineHeight: 1.6, display: "grid", gap: 10 };
const row: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 12, padding: "14px 0", borderBottom: "1px solid var(--line)", textDecoration: "none" };
