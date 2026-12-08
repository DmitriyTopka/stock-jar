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
  // A browser wallet (MetaMask, Rabby, Coinbase extension) connects directly. Only
  // without one do we fall back to the Coinbase Wallet popup, which some regions block.
  const connectWallet = () => connect({ connector: (Boolean((window as unknown as { ethereum?: unknown }).ethereum) && connectors.find((c) => c.type === "injected")) || connectors[0] });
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
    to: title.trim() || "Masha, 10",
    date: new Date(opensAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  };

  return (
    <main>
      <section className="wrapx hero" style={{ paddingTop: 48, paddingBottom: 24 }}>
        <div>
          <p style={eyebrow}>{t("Stock Jar on Base")}</p>
          <h1 className="serif" style={h1}>{t("A group gift of real stock.")}</h1>
          <p style={{ ...lead, fontSize: 22, lineHeight: 1.45, maxWidth: "30ch", margin: "0 0 10px" }}>
            {t("Instead of cash in an envelope, friends chip in from 10 cents. One jar fills with real stock, and the person you love opens it on their day.")}
          </p>
          <p style={{ fontSize: 17, color: "var(--muted)", margin: "0 0 28px" }}>
            {rich(t("For a {a}, a {b}, a {c}."), {
              a: <b style={occ}>{t("birthday")}</b>,
              b: <b style={occ}>{t("graduation")}</b>,
              c: <b style={occ}>{t("new baby")}</b>,
            })}
          </p>
          <div style={{ display: "flex", gap: 22, flexWrap: "wrap", alignItems: "center" }}>
            <a href="#start" className="btn-cream">{t("Start a jar")}</a>
            <a href="#how" className="sj-textlink">{t("See how it works")}</a>
          </div>
          <p style={{ margin: "18px 0 0", fontSize: 15, color: "var(--muted)", maxWidth: "46ch" }}>
            {t("Each friend needs a wallet on Base with a few dollars of ETH. Not available to people in the United States.")}
          </p>
          <p style={{ margin: "28px 0 0", fontSize: 15, color: "var(--muted)", display: "flex", gap: 10, alignItems: "flex-start" }}>
            <Lock />
            <span>
              {t("Nobody can take the money out, not even us.")}{" "}<a href="/proof">{t("Check it live")}</a>
              {stats && stats.realJars > 0 && stats.realPeople > 0 ? " · " + t("{jars}, {people} so far", {
                jars: t(stats.realJars === 1 ? "{count} jar" : "{count} jars", { count: stats.realJars }),
                people: t(stats.realPeople === 1 ? "{count} person" : "{count} people", { count: stats.realPeople }),
              }) : ""}
            </span>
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
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "12px 0 0", textAlign: "center" }}>{t("Example jar. Each coin is one friend's part.")}</p>
        </div>
      </section>

      <section id="how" className="wrapx sj-how" style={{ paddingTop: 96 }}>
        <div className="sj-how-head">
          <h2 className="serif" style={h2}>{t("How a jar works")}</h2>
          <p style={{ ...lead, maxWidth: "34ch" }}>{t("The jar holds the money, not us. It can only end one of two ways: the person opens it, or everyone gets their part back.")}</p>
          <a href="#start" className="btn-cream">{t("Start a jar")}</a>
        </div>
        <ol className="sj-steps">
          {STATES.map((st) => (
            <li key={st.title} className={st.state === "refunding" ? "sj-step sj-step-alt" : "sj-step"}>
              <div className="sj-step-jar">
                <JarPhoto coins={st.state === "collecting" ? demo(st.bands.length) : []} returning={st.state === "refunding" ? 3 : 0} state={st.state} ticker="AAPL" tag={{ to: "Masha", date: "Dec 24" }} />
              </div>
              <div>
                <p style={{ fontSize: 15, fontWeight: 600, color: "var(--gold)", margin: "0 0 4px" }}>{t(st.step)}</p>
                <h3 style={{ fontSize: 22, lineHeight: 1.3, margin: "0 0 6px" }}>{t(st.title)}</h3>
                <p style={{ ...small, margin: 0 }}>{t(st.text)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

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
              <button onClick={connectWallet} style={btn}>{t("Connect wallet to start a jar")}</button>
            ) : (
              <div>
                <a href={walletLink} style={{ ...btn, display: "inline-block", textDecoration: "none" }}>{t("Open in Coinbase Wallet")}</a>
                <button onClick={connectWallet} style={{ ...pill, marginLeft: 8 }}>{t("Other wallet")}</button>
                <p style={small}>{t("Starting a jar needs a wallet on Base. Coinbase Wallet and the Base app both work.")}</p>
              </div>
            )
          ) : created === null ? (
            <>
              <label style={label}>{t("What is it for")}</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("Masha, 10")} style={input} maxLength={80} />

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
          <h2 className="serif" style={h2}>{t("The jar holds the money. Not us.")}</h2>
          <p style={{ ...lead, marginBottom: 12 }}>
            {t("Every part sits in one public contract on Base and still counts as yours until the jar is opened. It has no owner and no admin key, so the person who built Stock Jar can't touch it either. Anyone can read the code and every jar on Basescan.")}
          </p>
          <a href="/proof" className="sj-textlink">{t("See the live proof")}</a>
        </div>
        <dl className="sj-facts">
          <div><dt>{t("contract")}</dt><dd><a href={`https://basescan.org/address/${JAR_ADDRESS}#code`} target="_blank" rel="noreferrer">{JAR_ADDRESS ? `${JAR_ADDRESS.slice(0, 6)}…${JAR_ADDRESS.slice(-4)}` : ""}</a></dd></div>
          <div><dt>{t("source")}</dt><dd>{t("verified on Basescan and Sourcify")}</dd></div>
          <div><dt>{t("owner")}</dt><dd>{t("none")}</dd></div>
          <div><dt>{t("admin key")}</dt><dd>{t("none")}</dd></div>
          <div><dt>{t("stock")}</dt><dd>{t("Coinbase Tokenized Stocks (AAPLc and others)")}</dd></div>
          <div><dt>{t("checks")}</dt><dd><a href="/proof">{t("read live from Base mainnet")}</a></dd></div>
        </dl>
      </section>

      <section className="wrapx" style={{ paddingTop: 80 }}>
        <h2 className="serif" style={h2}>{t("Questions people ask")}</h2>
        <div className="sj-faq">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <h3 style={{ fontSize: 17, fontWeight: 600, margin: "0 0 6px" }}>{t(q)}</h3>
              <p style={{ ...small, margin: 0 }}>{t(a)}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

// Text here is the English key; it is translated with t() where it is shown.
const STATES: { num: string; step: string; title: string; text: string; state: "collecting" | "opened" | "refunding"; bands: { amount: number }[] }[] = [
  { num: "01", step: "Step 1", title: "Friends chip in", text: "Anyone with the link adds their part with a note. Until the day, each part still belongs to the person who put it in.", state: "collecting", bands: [{ amount: 3 }, { amount: 2 }, { amount: 1 }] },
  { num: "02", step: "Step 2", title: "They open it on the day", text: "On the date you picked, the person it is for opens the jar and the stock lands in their wallet.", state: "opened", bands: [{ amount: 3 }, { amount: 2 }, { amount: 2 }, { amount: 1 }] },
  { num: "03", step: "If it never reaches them", title: "Or everyone gets their part back", text: "If it can't reach them, or nobody opens it by its last day, each part goes back only to whoever put it in.", state: "refunding", bands: [{ amount: 2 }, { amount: 2 }, { amount: 1 }] },
];

const lead: React.CSSProperties = { color: "var(--muted)", margin: "0 0 28px", fontSize: 18, lineHeight: 1.55, maxWidth: "52ch" };
const eyebrow: React.CSSProperties = { fontSize: 15, fontWeight: 600, color: "var(--gold)", margin: "0 0 16px" };
const occ: React.CSSProperties = { color: "var(--text)", fontWeight: 600 };
const h1: React.CSSProperties = { fontSize: "clamp(44px, 6.2vw, 76px)", lineHeight: 1.02, letterSpacing: "-0.035em", margin: "0 0 22px", textWrap: "balance" };
const h2: React.CSSProperties = { fontSize: "clamp(28px, 3.4vw, 38px)", lineHeight: 1.1, margin: "0 0 14px" };
const jarCard: React.CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", padding: 0 };

const needCard: React.CSSProperties = { padding: 24, borderRadius: 22, border: "1px solid var(--line)", background: "var(--card)", boxShadow: "var(--shadow)" };
const needList: React.CSSProperties = { margin: 0, paddingLeft: 18, color: "var(--text)", fontSize: 15, lineHeight: 1.6, display: "grid", gap: 10 };
const warn: React.CSSProperties = { color: "var(--gold)", fontSize: 15 };
const btn: React.CSSProperties = { background: "var(--cream)", color: "var(--ink)", border: "none", borderRadius: 999, padding: "14px 24px", fontSize: 16, fontWeight: 600 };
const pill: React.CSSProperties = { background: "transparent", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 999, padding: "10px 18px", fontSize: 15 };
const row: React.CSSProperties = { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 };
const label: React.CSSProperties = { display: "block", color: "var(--text)", fontSize: 15, fontWeight: 600, marginBottom: 10 };
const input: React.CSSProperties = { width: "100%", background: "var(--card)", boxShadow: "var(--shadow)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", fontSize: 17, marginBottom: 24 };
const small: React.CSSProperties = { color: "var(--muted)", fontSize: 15, marginTop: 12, lineHeight: 1.55 };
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
const errStyle: React.CSSProperties = { marginTop: 20, color: "#a3261b", fontSize: 15, lineHeight: 1.5 };

function Lock() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none", marginTop: 2 }}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="none" stroke="var(--gold-fill)" strokeWidth="1.8" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="var(--gold-fill)" strokeWidth="1.8" />
    </svg>
  );
}
