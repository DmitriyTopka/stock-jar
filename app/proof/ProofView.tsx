"use client";
// What /proof shows. The numbers are read on the server (page.tsx); this view
// only draws them, in the language picked in the header.

import { rich, useT } from "@/lib/i18n";

const SCAN = "https://basescan.org";
// Shown per row: state 0, 1, 2 of the jar contract.
const STATE = ["collecting", "opened", "returned to everyone"];

type Check = { ok: boolean; reason: string };
export type ProofRow = {
  id: string; title: string; test: boolean; demo?: boolean; recipient: string; ticker: string | null;
  opens: string; total: string; people: number; state: number;
};

export default function ProofView({ read, stats, blocked, normal, sanctioned, firstOpenId, firstRefundId, firstOpenTest, firstRefundTest, jarAddress, deployTx, deployBlock, rows, readAt }: {
  read: boolean;
  stats: { realJars: number; realPeople: number; realUSD: string; opened: number; refundedJars: number };
  blocked: Check;
  normal: Check;
  sanctioned: string;
  firstOpenId: string | null;
  firstRefundId: string | null;
  firstOpenTest?: boolean;
  firstRefundTest?: boolean;
  jarAddress: string;
  deployTx: string;
  deployBlock: string;
  rows: ProofRow[];
  readAt: string | null;
}) {
  const { t } = useT();
  return (
    <main style={wrap}>
      <h1 style={{ fontSize: 32, margin: "0 0 8px" }}>{t("Proof")}</h1>
      <p style={lead}>{t("Everything on this page is read from Base mainnet when you load it. Test jars are shown but never counted.")}</p>
      {!read && <p style={{ ...lead, color: "#fbbf24" }}>{t("The public Base RPC is busy right now, so the jar numbers could not be read. Reload in a minute.")}</p>}

      <section style={card}>
        <h2 style={h2}>{t("Real use")}</h2>
        <div style={{ display: "flex", gap: 28, flexWrap: "wrap" }}>
          <Stat big={String(stats.realJars)} small={t("jars", { count: stats.realJars })} />
          <Stat big={String(stats.realPeople)} small={t("wallets chipped in", { count: stats.realPeople })} />
          <Stat big={stats.realUSD} small={t("put in, at today's price")} />
          <Stat big={String(stats.opened)} small={t("opened")} />
          <Stat big={String(stats.refundedJars)} small={t("returned to everyone")} />
        </div>
      </section>

      <section style={card}>
        <h2 style={h2}>{t("What Base asked for (idea 1.4)")}</h2>
        <ul style={list}>
          <li>
            <b>{t("Create, send, claim.")}</b> {t("Anyone starts a jar, shares one link, the recipient opens it on the day.")}{" "}
            {firstOpenId ? <><a href={`/jar/${firstOpenId}`}>{t("Opened jar #{id}", { id: firstOpenId })}</a>{firstOpenTest ? ` (${t("our own test")})` : ""}</> : t("First opening is scheduled; it will be linked here.")}
          </li>
          <li>
            <b>{t("Who owns it before acceptance.")}</b>{" "}
            {rich(t("Until the jar is opened, every share belongs to the person who put it in ({code} in the contract)."), { code: <code>shareOf</code> })}
          </li>
          <li>
            <b>{t("Ineligible recipient refunds cleanly.")}</b>{" "}
            {rich(t("Live check on real Apple stock (AAPLc) right now: a sanctioned wallet ({wallet}, OFAC list) gets {blocked}; an ordinary wallet gets {normal}."), {
              wallet: `${sanctioned}…`,
              blocked: <b style={{ color: blocked.ok ? "#f87171" : "var(--green)" }}>{blocked.ok ? t("accepted (unexpected)") : t(blocked.reason)}</b>,
              normal: <b style={{ color: normal.ok ? "var(--green)" : "#f87171" }}>{normal.ok ? t("accepted") : t(normal.reason)}</b>,
            })}{" "}
            {t("The jar asks the stock's own policy registry, so the rule is Coinbase's, not ours. If a recipient becomes ineligible later, the jar switches to returns.")}
          </li>
          <li>
            <b>{t("Expired jar refunds cleanly.")}</b> {t("If nobody opens it by its last day, anyone can switch the jar to returns, and each share goes back only to whoever put it in.")}{" "}
            {firstRefundId ? <><a href={`/jar/${firstRefundId}`}>{t("Returned jar #{id}", { id: firstRefundId })}</a>{firstRefundTest ? ` (${t("our own test")})` : ""}</> : t("First live return is scheduled; it will be linked here.")}
          </li>
        </ul>
      </section>

      <section style={card}>
        <h2 style={h2}>{t("The contract")}</h2>
        <ul style={list}>
          <li>
            {rich(t("StockJar at {address}, source verified on Basescan (exact match) and {sourcify}."), {
              address: <a href={`${SCAN}/address/${jarAddress}#code`} target="_blank" rel="noreferrer"><code>{jarAddress}</code></a>,
              sourcify: <a href={`https://repo.sourcify.dev/8453/${jarAddress}`} target="_blank" rel="noreferrer">Sourcify</a>,
            })}
          </li>
          <li>
            {rich(t("Deployed in {block}, during the contest. No owner, no admin, no upgrade proxy."), {
              block: <a href={`${SCAN}/tx/${deployTx}`} target="_blank" rel="noreferrer">{t("block {number}", { number: deployBlock })}</a>,
            })}
          </li>
          <li>{t("Buying with ETH routes through LI.FI and is tagged with our Base Builder Code (ERC-8021).")}</li>
        </ul>
      </section>

      <h2 style={{ ...h2, marginTop: 8 }}>{t("Every jar")}</h2>
      {read && rows.length === 0 && <p style={muted}>{t("No jars yet.")}</p>}
      {rows.map((r) => (
        <a key={r.id} href={`/jar/${r.id}`} style={row}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>#{r.id} {r.title}{r.test ? ` · ${t("test")}` : r.demo ? ` · ${t("demo")}` : ""}</div>
            <div style={{ ...muted, fontSize: 13 }}>
              {t("for {name} · {ticker} · opens {date}", { name: r.recipient, ticker: r.ticker ?? t("unknown token"), date: r.opens })}
            </div>
          </div>
          <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
            <div>{r.total}</div>
            <div style={{ ...muted, fontSize: 13 }}>{t(r.people === 1 ? "{count} person" : "{count} people", { count: r.people })} · {t(STATE[r.state] ?? "")}</div>
          </div>
        </a>
      ))}
      {readAt && <p style={{ ...muted, fontSize: 13, marginTop: 20 }}>{t("Read at {date}.", { date: readAt })}</p>}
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
