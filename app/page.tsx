"use client";

import { useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain, usePublicClient } from "wagmi";
import { base } from "wagmi/chains";
import { useAttributedTx } from "@/lib/useAttributedTx";
import { DATA_SUFFIX } from "@/lib/builderCode";

type Priced = {
  ticker: string; label: string; address: string; market: boolean;
  name: string | null; logo: string | null; priceUSD: number | null;
};

const AMOUNTS = [5, 20, 50, 100, 500];
const MAX_USD = 25000;

export default function Home() {
  const [items, setItems] = useState<Priced[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [usd, setUsd] = useState(20);
  const [custom, setCustom] = useState("");
  const [preview, setPreview] = useState<{ out: number; tool: string; attached: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [attributionOk, setAttributionOk] = useState<boolean | null>(null);

  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();
  const tx = useAttributedTx();
  const pub = usePublicClient();

  useEffect(() => {
    fetch("/api/prices")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => setNote("Could not load prices. Refresh the page."));
  }, []);

  // Quote the real route as the amount changes, so the number on screen is the
  // number the router will actually fill - not a multiplication of a price feed.
  useEffect(() => {
    if (!picked || !address || usd <= 0) { setPreview(null); return; }
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/quote?ticker=${picked}&usd=${usd}&from=${address}`);
        const q = await r.json();
        if (alive && r.ok) setPreview({ out: Number(q.toAmountUSD), tool: q.tool ?? "a router", attached: Boolean(q.builderCodeAttached) });
        else if (alive) setPreview(null);
      } catch { if (alive) setPreview(null); }
    }, 600);
    return () => { alive = false; clearTimeout(t); };
  }, [picked, usd, address]);

  async function buy() {
    if (!picked || !address) return;
    setBusy(true); setNote(null); setHash(null);
    try {
      if (chainId !== base.id) await switchChainAsync({ chainId: base.id });
      const r = await fetch(`/api/quote?ticker=${picked}&usd=${usd}&from=${address}`);
      const q = await r.json();
      if (!r.ok) throw new Error(q.error ?? "no route");
      const sent = await tx.sendRaw({
        to: q.tx.to as `0x${string}`,
        data: q.tx.data as `0x${string}`,
        dataRaw: q.dataRaw as `0x${string}` | undefined,
        value: BigInt(q.tx.value ?? "0"),
      });
      setHash(sent);
      // Do not take attribution on faith: read the transaction back from the
      // chain and look for the suffix in what actually landed.
      try {
        const mined = await pub?.getTransaction({ hash: sent });
        const suffix = DATA_SUFFIX?.slice(2);
        setAttributionOk(Boolean(suffix && mined?.input.slice(2).endsWith(suffix)));
      } catch {
        setAttributionOk(null);
      }
    } catch (e: unknown) {
      setNote(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const chosen = items.find((i) => i.ticker === picked);

  return (
    <main style={{ maxWidth: 880, margin: "0 auto", padding: "48px 24px 80px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 40 }}>
        <div>
          <h1 style={{ fontSize: 34, margin: 0, letterSpacing: -0.5 }}>Own a piece of a company</h1>
          <p style={{ color: "var(--muted)", margin: "8px 0 0", fontSize: 17 }}>
            Apple, Nvidia, Meta, Alphabet. Five dollars is enough, and it comes
            straight from your wallet.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <a href="/jar" style={{ ...btnGhost, textDecoration: "none", display: "inline-block" }}>Stock Jar</a>
        <a href="/gift" style={{ ...btnGhost, textDecoration: "none", display: "inline-block" }}>Gift a share</a>
        {isConnected ? (
          <button onClick={() => disconnect()} style={btnGhost}>
            {address?.slice(0, 6)}…{address?.slice(-4)}
          </button>
        ) : (
          <button onClick={() => connect({ connector: connectors[0] })} style={btnPrimary}>
            Connect wallet
          </button>
        )}
        </div>
      </header>

      <p style={{ color: "var(--muted)", fontSize: 14, margin: "0 0 16px", lineHeight: 1.6 }}>
        Coinbase has issued {items.length || 13} companies on Base.{" "}
        {items.filter((i) => i.market).length || 4} of them have a live market today, and those
        are the ones you can buy. We check the route before we show a button.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 14 }}>
        {items.map((s) => {
          const on = s.ticker === picked;
          const open = s.market;
          return (
            <button
              key={s.ticker}
              onClick={() => open && setPicked(s.ticker)}
              disabled={!open}
              title={open ? undefined : "Issued by Coinbase, no trading market on Base yet"}
              style={{
                ...tile,
                borderColor: on ? "var(--blue)" : "var(--line)",
                background: on ? "var(--card-hover)" : "var(--card)",
                opacity: open ? 1 : 0.42,
                cursor: open ? "pointer" : "default",
              }}
            >
              {s.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.logo} alt="" width={32} height={32}
                  style={{ borderRadius: 8, marginBottom: 12, filter: open ? "none" : "grayscale(1)" }} />
              ) : (
                <div style={{ width: 32, height: 32, borderRadius: 8, background: "var(--line)", marginBottom: 12 }} />
              )}
              <div style={{ fontSize: 17, fontWeight: 600 }}>{s.label}</div>
              <div style={{ color: "var(--muted)", fontSize: 14, marginTop: 4 }}>
                {open
                  ? s.priceUSD ? `$${s.priceUSD.toFixed(2)} per share` : "loading…"
                  : "no market yet"}
              </div>
            </button>
          );
        })}
      </div>

      {chosen && (
        <section style={panel}>
          <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
            {AMOUNTS.map((a) => (
              <button
                key={a}
                onClick={() => { setUsd(a); setCustom(""); }}
                style={{ ...pill, borderColor: usd === a && !custom ? "var(--blue)" : "var(--line)" }}
              >
                ${a}
              </button>
            ))}
            <input
              value={custom}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9.]/g, "");
                setCustom(v);
                const n = Number(v);
                if (n > 0) setUsd(Math.min(n, MAX_USD));
              }}
              placeholder="any amount"
              inputMode="decimal"
              style={{
                ...pill,
                width: 130,
                borderColor: custom ? "var(--blue)" : "var(--line)",
                background: "var(--bg)",
              }}
            />
          </div>

          <p style={{ color: "var(--muted)", margin: "0 0 20px", fontSize: 15, lineHeight: 1.6 }}>
            ${usd.toLocaleString()} of {chosen.label}
            {chosen.priceUSD ? ` is about ${(usd / chosen.priceUSD).toFixed(4)} of a share.` : "."}{" "}
            Paid in ETH from your own wallet. Nothing is held by us at any point.
            {preview && (
              <>
              <span style={{ display: "block", marginTop: 8, color: "var(--text)" }}>
                Live route via {preview.tool}: you receive ${preview.out.toFixed(2)} worth,
                a spread of {(((preview.out - usd) / usd) * 100).toFixed(2)}%.
              </span>
              <span style={{ display: "block", marginTop: 6, fontSize: 13, color: preview.attached ? "var(--green)" : "#f87171" }}>
                {preview.attached
                  ? "Attributed onchain to builder code bc_1f65z2bm"
                  : "Attribution missing - this page is out of date, reload it"}
              </span>
              </>
            )}
          </p>

          <button onClick={buy} disabled={!isConnected || busy} style={{ ...btnPrimary, opacity: !isConnected || busy ? 0.5 : 1 }}>
            {busy ? "Confirm in your wallet…" : isConnected ? `Buy $${usd.toLocaleString()} of ${chosen.label}` : "Connect wallet first"}
          </button>

          {hash && (
            <p style={{ marginTop: 18, color: "var(--green)", fontSize: 15 }}>
              Done.{" "}
              <a href={`https://basescan.org/tx/${hash}`} target="_blank" rel="noreferrer">
                See it on Basescan
              </a>
              {attributionOk !== null && (
                <span style={{ display: "block", marginTop: 6, fontSize: 13, color: attributionOk ? "var(--green)" : "#f87171" }}>
                  {attributionOk
                    ? "Builder code confirmed in the mined transaction"
                    : `Your wallet rebuilt this transaction and dropped the attribution${tx.walletDeclaresSuffix ? "" : " - it does not support the dataSuffix capability"}`}
                </span>
              )}
            </p>
          )}
          {note && <p style={{ marginTop: 18, color: "#f87171", fontSize: 15 }}>{note}</p>}
        </section>
      )}

      <footer style={{ marginTop: 56, paddingTop: 24, borderTop: "1px solid var(--line)", color: "var(--muted)", fontSize: 13, lineHeight: 1.7 }}>
        Coinbase Tokenized Stocks are issued by Coinbase and available to eligible
        users outside the United States only. Visitors connecting from the US are
        blocked. This is not investment advice, and this app never takes custody of
        your funds or your keys.
      </footer>
    </main>
  );
}

const btnPrimary: React.CSSProperties = {
  background: "var(--blue)", color: "#fff", border: "none",
  borderRadius: 12, padding: "14px 22px", fontSize: 16, fontWeight: 600,
};
const btnGhost: React.CSSProperties = {
  background: "transparent", color: "var(--text)", border: "1px solid var(--line)",
  borderRadius: 12, padding: "12px 18px", fontSize: 15,
};
const tile: React.CSSProperties = {
  border: "1px solid var(--line)", borderRadius: 16, padding: 18,
  textAlign: "left", color: "var(--text)", transition: "background .15s",
};
const panel: React.CSSProperties = {
  marginTop: 28, border: "1px solid var(--line)", borderRadius: 18,
  padding: 24, background: "var(--card)",
};
const pill: React.CSSProperties = {
  background: "transparent", color: "var(--text)", border: "1px solid var(--line)",
  borderRadius: 999, padding: "10px 20px", fontSize: 15, fontWeight: 600,
};
