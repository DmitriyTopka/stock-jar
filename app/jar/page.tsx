"use client";

import { useState } from "react";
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
      {/* On the standalone Stock Jar site "/" is this page, so the shop link goes to Gift a Share. */}
      <a href={process.env.NEXT_PUBLIC_SITE === "jar" ? "https://stockgift-pi.vercel.app" : "/"} style={back}>← back to the shop</a>
      <h1 style={{ fontSize: 32, margin: "16px 0 8px" }}>Start a Stock Jar</h1>
      <p style={lead}>
        One link, many people, one real share for someone you love. Friends and family each put in a
        piece of the same company. It opens on the day you choose, and if it can&apos;t reach the person,
        everyone gets their own part back.
      </p>

      {!JAR_ADDRESS && <p style={warn}>The jar contract is not deployed on this network yet.</p>}

      {!isConnected ? (
        <button onClick={() => connect({ connector: connectors[0] })} style={btn}>Connect wallet</button>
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
    </main>
  );
}

const wrap: React.CSSProperties = { maxWidth: 620, margin: "0 auto", padding: "48px 16px 80px" };
const back: React.CSSProperties = { color: "var(--muted)", fontSize: 14, textDecoration: "none" };
const lead: React.CSSProperties = { color: "var(--muted)", margin: "0 0 32px", fontSize: 16, lineHeight: 1.6 };
const warn: React.CSSProperties = { color: "#fbbf24", fontSize: 15 };
const btn: React.CSSProperties = { background: "var(--blue)", color: "#fff", border: "none", borderRadius: 12, padding: "14px 22px", fontSize: 16, fontWeight: 600 };
const pill: React.CSSProperties = { background: "transparent", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 999, padding: "10px 18px", fontSize: 15 };
const row: React.CSSProperties = { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 };
const label: React.CSSProperties = { display: "block", color: "var(--muted)", fontSize: 13, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 };
const input: React.CSSProperties = { width: "100%", background: "var(--card)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", fontSize: 17, marginBottom: 24 };
const small: React.CSSProperties = { color: "var(--muted)", fontSize: 13, marginTop: 12, lineHeight: 1.6 };
const code: React.CSSProperties = { display: "block", wordBreak: "break-all", fontSize: 13, background: "var(--card)", padding: 12, borderRadius: 10 };
const errStyle: React.CSSProperties = { marginTop: 20, color: "#f87171", fontSize: 15, lineHeight: 1.5 };
