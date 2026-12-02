"use client";

import { useEffect, useState } from "react";
import JarArt from "@/components/JarArt";
import { useViewOnly, VIEW_ONLY_NOTE } from "@/lib/geo";
import { useAccount, useConnect, usePublicClient } from "wagmi";
import { parseUnits, parseEventLogs, isAddress } from "viem";
import { JAR_ABI, JAR_ADDRESS, JAR_CHAIN, JAR_STOCKS, DECIMALS, plainError } from "@/lib/jar";
import { useJarTx } from "@/lib/useJarTx";

const DAY = 86400;

function toInputDate(d: Date) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function NewJar() {
  const [title, setTitle] = useState("");
  const [recipient, setRecipient] = useState("");
  const [ticker, setTicker] = useState(JAR_STOCKS[0]?.ticker ?? "");
  const [opensAt, setOpensAt] = useState(toInputDate(new Date(Date.now() + 7 * DAY * 1000)));
  const [graceDays, setGraceDays] = useState(30);
  const [cap, setCap] = useState("10");
  const [step, setStep] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<bigint | null>(null);
  const [stats, setStats] = useState<{ realJars: number; realPeople: number } | null>(null);
  const [hasWallet, setHasWallet] = useState(true);
  const [walletLink, setWalletLink] = useState("https://go.cb-w.com/dapp");
  const viewOnly = useViewOnly();
  useEffect(() => {
    setHasWallet(Boolean((window as unknown as { ethereum?: unknown }).ethereum));
    setWalletLink(`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(window.location.href)}`);
    fetch("/api/stats").then((r) => (r.ok ? r.json() : null)).then((s) => s && setStats(s)).catch(() => {});
  }, []);

  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const pub = usePublicClient({ chainId: JAR_CHAIN.id });
  const send = useJarTx();
  const stock = JAR_STOCKS.find((s) => s.ticker === ticker)!;

  async function create() {
    if (!address || !pub || !JAR_ADDRESS) return;
    setErr(null);
    try {
      if (!title.trim()) throw new Error("Give the jar a name people will recognise, like “Masha turns 10”.");
      if (!isAddress(recipient)) throw new Error("The recipient needs a wallet address on Base (0x…).");
      const unlockAt = BigInt(Math.floor(new Date(opensAt).getTime() / 1000));
      const expiresAt = unlockAt + BigInt(graceDays * DAY);
      const capRaw = parseUnits(cap, DECIMALS);
      const args = [stock.address, recipient, unlockAt, expiresAt, capRaw, title.trim()] as const;

      // Ask the chain first. This is where an ineligible recipient is caught,
      // before anyone puts a cent in.
      setStep("Checking the recipient can receive this stock…");
      await pub.simulateContract({ address: JAR_ADDRESS, abi: JAR_ABI, functionName: "create", args, account: address });

      setStep("Creating the jar…");
      const h = await send({ address: JAR_ADDRESS, abi: JAR_ABI, functionName: "create", args });
      const rc = await pub.waitForTransactionReceipt({ hash: h });
      const ev = parseEventLogs({ abi: JAR_ABI, logs: rc.logs, eventName: "JarCreated" })[0];
      setCreated(ev.args.jarId);
      setStep(null);
    } catch (e) {
      setStep(null);
      setErr(plainError(e));
    }
  }

  const link = created !== null && typeof window !== "undefined" ? `${window.location.origin}/jar/${created}` : null;

  return (
    <main style={wrap}>
      <div style={{ display: "flex", gap: 20, alignItems: "center", margin: "16px 0 8px", flexWrap: "wrap" }}>
        <JarArt bands={[{ amount: 3 }, { amount: 2 }, { amount: 2 }, { amount: 1 }]} state="collecting" size={96} />
        <h1 style={{ fontSize: 34, margin: 0, flex: "1 1 260px", lineHeight: 1.15 }}>Chip in on real stock, together.</h1>
      </div>
      <p style={lead}>
        Friends and family each put a piece of Apple, Nvidia, Alphabet or Meta stock into one jar for someone
        they love. It opens on the day you pick. If it can&apos;t reach them, everyone takes their own part back.
        Nobody holds the money in the meantime.
      </p>

      <ol style={steps}>
        <li style={stepItem}><b>Start a jar.</b> Who it&apos;s for, which company, the day it opens.</li>
        <li style={stepItem}><b>Send the link.</b> Each friend chips in from $1, paid in ETH on Base, with a note.</li>
        <li style={stepItem}><b>On the day, they open it.</b> The stock lands in their wallet. Missed the day or can&apos;t receive it? Each person takes their own part back.</li>
      </ol>

      <p style={{ ...small, margin: "0 0 28px" }}>
        Live on Base mainnet. The contract is{" "}
        <a href={`https://basescan.org/address/${JAR_ADDRESS}#code`} target="_blank" rel="noreferrer">verified on Basescan</a>{" "}
        and has no admin key.{stats && stats.realJars > 0 ? ` ${stats.realJars} ${stats.realJars === 1 ? "jar" : "jars"}, ${stats.realPeople} ${stats.realPeople === 1 ? "person" : "people"} chipped in so far.` : ""}{" "}
        <a href="/proof">See the proof</a>.
      </p>

      {!JAR_ADDRESS && <p style={warn}>The jar contract is not deployed on this network yet.</p>}

      {viewOnly !== false ? (
        viewOnly && (
          <div>
            <p style={{ ...small, color: "#fbbf24", marginTop: 0 }}>{VIEW_ONLY_NOTE.replace("on this page", "on the jar and proof pages")}</p>
            <a href="/proof" style={{ ...btn, display: "inline-block", textDecoration: "none" }}>See every jar and the live checks</a>
          </div>
        )
      ) : !isConnected ? (
        hasWallet ? (
          <button onClick={() => connect({ connector: connectors[0] })} style={btn}>Connect wallet to start a jar</button>
        ) : (
          <div>
            <a href={walletLink} style={{ ...btn, display: "inline-block", textDecoration: "none" }}>Open in Coinbase Wallet</a>
            <button onClick={() => connect({ connector: connectors[0] })} style={{ ...pill, marginLeft: 8 }}>Other wallet</button>
            <p style={small}>Starting a jar needs a wallet on Base. Coinbase Wallet and the Base app both work.</p>
          </div>
        )
      ) : created === null ? (
        <>
          <label style={label}>What is it for</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masha turns 10" style={input} maxLength={80} />

          <label style={label}>Who receives it (their wallet on Base)</label>
          <input value={recipient} onChange={(e) => setRecipient(e.target.value.trim())} placeholder="0x…" style={input} />

          <label style={label}>Which company</label>
          <div style={row}>
            {JAR_STOCKS.map((s) => (
              <button key={s.ticker} onClick={() => setTicker(s.ticker)}
                style={{ ...pill, borderColor: s.ticker === ticker ? "var(--blue)" : "var(--line)" }}>{s.label}</button>
            ))}
          </div>

          <label style={label}>Opens on</label>
          <input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} style={input} />

          <label style={label}>If nobody opens it, shares go back after</label>
          <div style={row}>
            {[1, 7, 30, 90].map((d) => (
              <button key={d} onClick={() => setGraceDays(d)}
                style={{ ...pill, borderColor: d === graceDays ? "var(--blue)" : "var(--line)" }}>
                {d === 1 ? "1 day" : `${d} days`}
              </button>
            ))}
          </div>

          <label style={label}>Limit, in shares</label>
          <input value={cap} onChange={(e) => setCap(e.target.value)} inputMode="decimal" style={input} />

          <button onClick={create} disabled={!!step || !JAR_ADDRESS} style={{ ...btn, opacity: step ? 0.5 : 1 }}>
            {step ?? "Create the jar"}
          </button>
          <p style={small}>
            You don&apos;t put anything in by creating it, and you get no control over the money after.
            Nobody can open the jar early, including you.
          </p>
        </>
      ) : (
        <div style={{ marginTop: 8, padding: 20, border: "1px solid var(--green)", borderRadius: 16 }}>
          <p style={{ margin: "0 0 12px", color: "var(--green)" }}>The jar is ready. Send this link to the family chat:</p>
          <code style={code}>{link}</code>
          <p style={small}>Anyone with the link can add to the jar. Only the recipient can open it.</p>
          <a href={`/jar/${created}`} style={{ ...btn, display: "inline-block", textDecoration: "none", marginTop: 8 }}>Open the jar page</a>
        </div>
      )}
      {err && <p style={errStyle}>{err}</p>}

      <section style={{ marginTop: 48 }}>
        <h2 style={{ fontSize: 20, margin: "0 0 12px" }}>Questions people ask</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} style={faq}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>{q}</summary>
            <p style={{ ...small, margin: "10px 0 0" }}>{a}</p>
          </details>
        ))}
      </section>
    </main>
  );
}

const wrap: React.CSSProperties = { maxWidth: 620, margin: "0 auto", padding: "28px 16px 56px" };
const lead: React.CSSProperties = { color: "var(--muted)", margin: "0 0 32px", fontSize: 16, lineHeight: 1.6 };
const warn: React.CSSProperties = { color: "#fbbf24", fontSize: 15 };
const btn: React.CSSProperties = { background: "var(--blue)", color: "#fff", border: "none", borderRadius: 12, padding: "14px 22px", fontSize: 16, fontWeight: 600 };
const pill: React.CSSProperties = { background: "transparent", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 999, padding: "10px 18px", fontSize: 15 };
const row: React.CSSProperties = { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 };
const label: React.CSSProperties = { display: "block", color: "var(--muted)", fontSize: 13, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 };
const input: React.CSSProperties = { width: "100%", background: "var(--card)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", fontSize: 17, marginBottom: 24 };
const small: React.CSSProperties = { color: "var(--muted)", fontSize: 13, marginTop: 12, lineHeight: 1.6 };
const code: React.CSSProperties = { display: "block", wordBreak: "break-all", fontSize: 13, background: "var(--card)", padding: 12, borderRadius: 10 };
const FAQ: [string, string][] = [
  ["Who holds the money until the jar opens?",
    "Nobody. Each share sits in the jar contract and still counts as yours until the recipient opens the jar. The contract has no owner and no admin key, so neither we nor the person who started the jar can take it out."],
  ["What if the person never opens it, or can't receive it?",
    "Every jar has a last day. After it, or as soon as the stock's own rules say the recipient can't hold it, anyone can switch the jar to returns, and each share goes back only to the wallet that put it in."],
  ["Is it real stock?",
    "It's a Coinbase Tokenized Stock on Base (AAPLc for Apple, and so on), issued by Coinbase. It is available to eligible users outside the United States only, and the token itself checks who may receive it."],
  ["What does it cost?",
    "Starting a jar costs only the Base network fee, usually under one cent. Chipping in costs the stock you buy plus the swap and network fees, which your wallet shows before you sign. We take nothing."],
  ["Which wallet do I need?",
    "Any wallet on Base: Coinbase Wallet, the Base app, MetaMask or Rabby. You pay in ETH on Base; the page buys the stock and puts it in the jar."],
];

const faq: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", marginBottom: 10, background: "var(--card)" };
const steps: React.CSSProperties = { margin: "0 0 20px", paddingLeft: 22, color: "var(--text)", fontSize: 16, lineHeight: 1.55 };
const stepItem: React.CSSProperties = { marginBottom: 10 };
const errStyle: React.CSSProperties = { marginTop: 20, color: "#f87171", fontSize: 15, lineHeight: 1.5 };
