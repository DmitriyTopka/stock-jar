"use client";

import { useEffect, useState } from "react";
import { colorFor } from "@/components/JarArt";
import JarPhoto from "@/components/JarPhoto";
import type { JarCoin } from "@/lib/jarItems";

// Pretend coins for the example jars on this page only. They are labelled as
// an example; real jars always draw coins from the contract.
const demo = (n: number): JarCoin[] => Array.from({ length: n }, (_, i) => ({ who: `example${i}`, color: colorFor(i), amount: 0n, note: "", index: i }));
import { useViewOnly, VIEW_ONLY_NOTE } from "@/lib/geo";
import { useAccount, useConnect, usePublicClient } from "wagmi";
import { parseUnits, parseEventLogs, isAddress } from "viem";
import { JAR_ABI, JAR_ADDRESS, JAR_CHAIN, JAR_STOCKS, DECIMALS, plainError } from "@/lib/jar";
import { useJarTx } from "@/lib/useJarTx";
import { rich, useT } from "@/lib/i18n";

const DAY = 86400;

function toInputDate(d: Date) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function NewJar() {
  const { t } = useT();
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
      if (!title.trim()) throw new Error(t("Give the jar a name people will recognise, like “Masha turns 10”."));
      if (!isAddress(recipient)) throw new Error(t("The recipient needs a wallet address on Base (0x…)."));
      const unlockAt = BigInt(Math.floor(new Date(opensAt).getTime() / 1000));
      const expiresAt = unlockAt + BigInt(graceDays * DAY);
      const capRaw = parseUnits(cap, DECIMALS);
      const args = [stock.address, recipient, unlockAt, expiresAt, capRaw, title.trim()] as const;

      // Ask the chain first. This is where an ineligible recipient is caught,
      // before anyone puts a cent in.
      setStep(t("Checking the recipient can receive this stock…"));
      await pub.simulateContract({ address: JAR_ADDRESS, abi: JAR_ABI, functionName: "create", args, account: address });

      setStep(t("Creating the jar…"));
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

  const short = JAR_ADDRESS ? `${JAR_ADDRESS.slice(0, 6)}…${JAR_ADDRESS.slice(-4)}` : "";
  const preview = {
    to: title.trim() || t("Masha turns 10"),
    date: new Date(opensAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  };

  return (
    <main>
      <section className="wrapx hero" style={{ paddingTop: 48, paddingBottom: 24 }}>
        <div>
          <p style={eyebrow}>{t("Group gifts on Base")}</p>
          <h1 className="serif" style={h1}>{t("Chip in on real stock, together.")}</h1>
          <p style={lead}>
            {t("Friends each put a few dollars of Apple, Nvidia, Alphabet or Meta stock into one jar for someone they love. It opens on the day you pick. If it never reaches them, everyone takes their own part back.")}
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <a href="#start" className="btn-cream">{t("Start a jar")}</a>
            <a href="#how" className="btn-ghost">{t("See how it ends")}</a>
          </div>
          <p style={{ margin: "22px 0 6px", fontSize: 15.5 }}>{t("Your part stays yours until they open it.")}</p>
          <p className="proofline" style={{ margin: 0 }}>
            {rich(t("contract {address} · verified · no admin key · {proof}"), {
              address: <a href={`https://basescan.org/address/${JAR_ADDRESS}#code`} target="_blank" rel="noreferrer">{short}</a>,
              proof: <a href="/proof">{t("live proof")}</a>,
            })}
            {stats && stats.realJars > 0 && stats.realPeople > 0 ? " · " + t("{jars}, {people} so far", {
              jars: t(stats.realJars === 1 ? "{count} jar" : "{count} jars", { count: stats.realJars }),
              people: t(stats.realPeople === 1 ? "{count} person" : "{count} people", { count: stats.realPeople }),
            }) : ""}
          </p>
        </div>
        <div className="jarside" style={jarCard}>
          <div style={{ width: "100%", maxWidth: 440 }}>
            <JarPhoto coins={demo(3)} state="collecting" ticker={ticker.replace(/c$/, "")} tag={preview} />
          </div>
          <div style={{ ...row, justifyContent: "center", marginTop: 10 }} role="group" aria-label={t("Which company")}>
            {JAR_STOCKS.map((s) => (
              <button key={s.ticker} onClick={() => setTicker(s.ticker)} aria-pressed={s.ticker === ticker}
                style={{ ...pill, borderColor: s.ticker === ticker ? "var(--gold)" : "var(--line)" }}>{s.label}</button>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", marginTop: 14, gap: 12, flexWrap: "wrap" }}>
            <span className="mono" style={{ fontSize: 12.5, color: "var(--muted)" }}>{t("EXAMPLE JAR")}</span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>{t("One coin for every friend who chips in. The tag fills in as you start yours.")}</span>
          </div>
        </div>
      </section>

      <div style={{ background: "var(--dark)", marginTop: 64, padding: "64px 0 72px" }}>
      <section id="how" className="wrapx">
        <h2 className="serif" style={{ ...h2, color: "#f6ecda" }}>{t("One jar, three ways it can end")}</h2>
        <p style={{ ...lead, maxWidth: "60ch", color: "#d9c8aa" }}>{t("Nobody holds the money in between. The jar does, and it only ever lets the stock go one of two ways.")}</p>
        <div className="states">
          {STATES.map((st) => (
            <div key={st.title} style={stateCard}>
              <div style={{ maxWidth: 260, margin: "0 auto" }}>
                <JarPhoto coins={st.state === "collecting" ? demo(st.bands.length) : []} returning={st.state === "refunding" ? 3 : 0} state={st.state} ticker="AAPL" tag={{ to: "Masha", date: "Dec 24" }} />
              </div>
              <p className="mono" style={{ fontSize: 12, color: "var(--gold)", margin: "16px 0 6px", letterSpacing: 1 }}>{st.num} · {t(st.step)}</p>
              <h3 style={{ fontSize: 18, margin: "0 0 8px" }}>{t(st.title)}</h3>
              <p style={{ ...small, margin: 0, fontSize: 14.5 }}>{t(st.text)}</p>
            </div>
          ))}
        </div>
      </section>
      </div>

      <section id="start" className="wrapx split" style={{ paddingTop: 72 }}>
        <div>
          <h2 className="serif" style={h2}>{t("Start a jar")}</h2>
          {!JAR_ADDRESS && <p style={warn}>{t("The jar contract is not deployed on this network yet.")}</p>}

          <label style={label}>{t("Which company")}</label>
          <div style={row}>
            {JAR_STOCKS.map((s) => (
              <button key={s.ticker} onClick={() => setTicker(s.ticker)} aria-pressed={s.ticker === ticker}
                style={{ ...pill, borderColor: s.ticker === ticker ? "var(--gold)" : "var(--line)" }}>{s.label}</button>
            ))}
          </div>

          {viewOnly !== false ? (
            viewOnly && (
              <div>
                <p style={{ ...small, color: "var(--gold)", marginTop: 0 }}>{t(VIEW_ONLY_NOTE.replace("on this page", "on the jar and proof pages"))}</p>
                <a href="/proof" style={{ ...btn, display: "inline-block", textDecoration: "none" }}>{t("See every jar and the live checks")}</a>
              </div>
            )
          ) : !isConnected ? (
            hasWallet ? (
              <button onClick={() => connect({ connector: connectors[0] })} style={btn}>{t("Connect wallet to start a jar")}</button>
            ) : (
              <div>
                <a href={walletLink} style={{ ...btn, display: "inline-block", textDecoration: "none" }}>{t("Open in Coinbase Wallet")}</a>
                <button onClick={() => connect({ connector: connectors[0] })} style={{ ...pill, marginLeft: 8 }}>{t("Other wallet")}</button>
                <p style={small}>{t("Starting a jar needs a wallet on Base. Coinbase Wallet and the Base app both work.")}</p>
              </div>
            )
          ) : created === null ? (
            <>
              <label style={label}>{t("What is it for")}</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Masha turns 10")} style={input} maxLength={80} />

              <label style={label}>{t("Who receives it (their wallet on Base)")}</label>
              <input value={recipient} onChange={(e) => setRecipient(e.target.value.trim())} placeholder="0x…" style={input} />

              <label style={label}>{t("Opens on")}</label>
              <input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} style={input} />

              <label style={label}>{t("If nobody opens it, parts go back after")}</label>
              <div style={row}>
                {[0.5, 1, 7, 30, 90].map((d) => (
                  <button key={d} onClick={() => setGraceDays(d)}
                    style={{ ...pill, borderColor: d === graceDays ? "var(--gold)" : "var(--line)" }}>
                    {d < 1 ? t("12 hours") : t(d === 1 ? "{count} day" : "{count} days", { count: d })}
                  </button>
                ))}
              </div>

              <label style={label}>{t("Limit, in shares")}</label>
              <input value={cap} onChange={(e) => setCap(e.target.value)} inputMode="decimal" style={input} />

              <button onClick={create} disabled={!!step || !JAR_ADDRESS} style={{ ...btn, opacity: step ? 0.5 : 1 }}>
                {step ?? t("Create the jar")}
              </button>
              <p style={small}>
                {t("You don't put anything in by creating it, and you get no control over the money after. Nobody can open the jar early, including you.")}
              </p>
            </>
          ) : (
            <div style={{ marginTop: 8, padding: 20, border: "1px solid var(--green)", borderRadius: 16 }}>
              <p style={{ margin: "0 0 12px", color: "var(--green)" }}>{t("The jar is ready. Send this link to the family chat:")}</p>
              <code style={code}>{link}</code>
              <p style={small}>{t("Anyone with the link can add to the jar. Only the recipient can open it.")}</p>
              <a href={`/jar/${created}`} style={{ ...btn, display: "inline-block", textDecoration: "none", marginTop: 8 }}>{t("Open the jar page")}</a>
            </div>
          )}
          {err && <p style={errStyle}>{t(err)}</p>}
        </div>

        <aside style={needCard}>
          <h3 style={{ fontSize: 17, margin: "0 0 12px" }}>{t("What you need")}</h3>
          <ul style={needList}>
            <li>{t("A wallet on Base. Coinbase Wallet or the Base app both work, and setting one up takes about five minutes.")}</li>
            <li>{t("About $3 of ETH on Base for each friend who chips in. The page buys the stock with it and shows the exact amount before anyone signs.")}</li>
            <li>{t("Your friend's wallet address on Base, for the person the jar is for.")}</li>
          </ul>
          <p style={{ ...small, marginBottom: 0 }}>
            {rich(t("New to wallets? {link}, add a few dollars of ETH on Base, then open this page from inside it."), {
              link: <a href="https://www.coinbase.com/wallet" target="_blank" rel="noreferrer">{t("Get Coinbase Wallet")}</a>,
            })}
          </p>
        </aside>
      </section>

      <section className="wrapx split" style={{ paddingTop: 80 }}>
        <div>
          <h2 className="serif" style={h2}>{t("Who holds the money")}</h2>
          <p className="serif" style={{ fontSize: 26, margin: "0 0 14px", color: "var(--gold)" }}>{t("The contract does. Not me.")}</p>
          <p style={{ ...lead, marginBottom: 0 }}>
            {t("Every part sits in one public contract on Base and still counts as yours until the jar is opened. It has no owner and no admin key, so the person who built Stock Jar can't touch it either. Anyone can read the code and every jar on Basescan.")}
          </p>
        </div>
        <div style={{ ...needCard, background: "transparent" }}>
          <p className="proofline" style={{ margin: 0 }}>
            {t("contract")}&nbsp;&nbsp;<a href={`https://basescan.org/address/${JAR_ADDRESS}#code`} target="_blank" rel="noreferrer">{JAR_ADDRESS}</a><br />
            {t("source")}&nbsp;&nbsp;&nbsp;&nbsp;{t("verified on Basescan and Sourcify")}<br />
            {t("owner")}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{t("none")}<br />
            {t("admin key")}&nbsp;{t("none")}<br />
            {t("stock")}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{t("Coinbase Tokenized Stocks (AAPLc and others)")}<br />
            {t("checks")}&nbsp;&nbsp;&nbsp;&nbsp;<a href="/proof">{t("read live from Base mainnet")}</a>
          </p>
        </div>
      </section>

      <section className="wrapx" style={{ paddingTop: 80 }}>
        <div style={{ maxWidth: 760 }}>
        <h2 className="serif" style={h2}>{t("Questions people ask")}</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} style={faq}>
            <summary style={{ cursor: "pointer", fontWeight: 500, fontSize: 16 }}>{t(q)}</summary>
            <p style={{ ...small, margin: "10px 0 0", fontSize: 14.5 }}>{t(a)}</p>
          </details>
        ))}
        </div>
      </section>
    </main>
  );
}

// Text here is the English key; it is translated with t() where it is shown.
const STATES: { num: string; step: string; title: string; text: string; state: "collecting" | "opened" | "refunding"; bands: { amount: number }[] }[] = [
  { num: "01", step: "COLLECTING", title: "Friends chip in", text: "Anyone with the link adds their part with a note. Until the day, each part still belongs to the person who put it in.", state: "collecting", bands: [{ amount: 3 }, { amount: 2 }, { amount: 1 }] },
  { num: "02", step: "OPENED", title: "They open it on the day", text: "On the date you picked, the person it is for opens the jar and the stock lands in their wallet.", state: "opened", bands: [{ amount: 3 }, { amount: 2 }, { amount: 2 }, { amount: 1 }] },
  { num: "03", step: "RETURNED", title: "Or everyone gets their part back", text: "If it can't reach them, or nobody opens it by its last day, each part goes back only to whoever put it in.", state: "refunding", bands: [{ amount: 2 }, { amount: 2 }, { amount: 1 }] },
];

const lead: React.CSSProperties = { color: "var(--muted)", margin: "0 0 28px", fontSize: 18, lineHeight: 1.55, maxWidth: "52ch" };
const eyebrow: React.CSSProperties = { fontSize: 13, fontWeight: 600, letterSpacing: 1.4, textTransform: "uppercase", color: "var(--gold)", margin: "0 0 18px", fontFamily: "var(--sans)" };
const h1: React.CSSProperties = { fontSize: "clamp(40px, 6vw, 64px)", lineHeight: 1.04, margin: "0 0 22px" };
const h2: React.CSSProperties = { fontSize: "clamp(28px, 3.4vw, 38px)", lineHeight: 1.1, margin: "0 0 14px" };
const jarCard: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", padding: 0 };
const stateCard: React.CSSProperties = { padding: 24, borderRadius: 22, border: "1px solid var(--line)", background: "var(--card)", boxShadow: "var(--shadow)" };
const needCard: React.CSSProperties = { padding: 24, borderRadius: 22, border: "1px solid var(--line)", background: "var(--card)", boxShadow: "var(--shadow)" };
const needList: React.CSSProperties = { margin: 0, paddingLeft: 18, color: "var(--text)", fontSize: 15, lineHeight: 1.6, display: "grid", gap: 10 };
const warn: React.CSSProperties = { color: "var(--gold)", fontSize: 15 };
const btn: React.CSSProperties = { background: "var(--cream)", color: "var(--ink)", border: "none", borderRadius: 999, padding: "14px 24px", fontSize: 16, fontWeight: 600 };
const pill: React.CSSProperties = { background: "transparent", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 999, padding: "10px 18px", fontSize: 15 };
const row: React.CSSProperties = { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 };
const label: React.CSSProperties = { display: "block", color: "var(--gold)", fontSize: 13, fontWeight: 600, marginBottom: 10, textTransform: "uppercase", letterSpacing: 1 };
const input: React.CSSProperties = { width: "100%", background: "var(--card)", boxShadow: "var(--shadow)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", fontSize: 17, marginBottom: 24 };
const small: React.CSSProperties = { color: "var(--muted)", fontSize: 14.5, marginTop: 12, lineHeight: 1.55 };
const code: React.CSSProperties = { display: "block", wordBreak: "break-all", fontSize: 13, background: "var(--card)", boxShadow: "var(--shadow)", padding: 12, borderRadius: 10 };
// English keys, translated with t() where they are shown.
const FAQ: [string, string][] = [
  ["Who holds the money until the jar opens?",
    "Nobody. Each part sits in the jar contract and still counts as yours until the recipient opens the jar. The contract has no owner and no admin key, so neither we nor the person who started the jar can take it out."],
  ["What if the person never opens it, or can't receive it?",
    "Every jar has a last day. After it, or as soon as the stock's own rules say the recipient can't hold it, anyone can switch the jar to returns, and each part goes back only to the wallet that put it in."],
  ["Is it real stock?",
    "It's a Coinbase Tokenized Stock on Base (AAPLc for Apple, and so on), issued by Coinbase. It is available to eligible users outside the United States only, and the token itself checks who may receive it."],
  ["What does it cost?",
    "Starting a jar costs only the Base network fee, usually under one cent. Chipping in costs the stock you buy plus the swap and network fees, which your wallet shows before you sign. We take nothing."],
  ["What does the person get, and can they sell it?",
    "Real tokenized stock in their own wallet, for example AAPLc for Apple, issued by Coinbase. They can hold it or sell it from the same wallet, as the stock's own rules allow where they live."],
  ["My friend lives in the United States. Can they join?",
    "They can open the jar page and see everything, but they can't chip in or receive the stock. That rule comes from the stock itself, not from us: Coinbase Tokenized Stocks are not offered to people in the US."],
  ["Which wallet do I need?",
    "Any wallet on Base: Coinbase Wallet, the Base app, MetaMask or Rabby. You pay in ETH on Base; the page buys the stock and puts it in the jar."],
];

const faq: React.CSSProperties = { borderBottom: "1px solid var(--line)", padding: "18px 2px" };
const errStyle: React.CSSProperties = { marginTop: 20, color: "#f87171", fontSize: 15, lineHeight: 1.5 };
