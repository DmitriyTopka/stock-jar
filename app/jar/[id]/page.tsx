"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useAccount, usePublicClient, useSwitchChain } from "wagmi";
import { useWalletChoice } from "@/lib/useWalletChoice";
import { formatUnits, parseUnits } from "viem";
import { ERC20_ABI } from "@/lib/stockGift";
import { JAR_ABI, JAR_ADDRESS, JAR_CHAIN, JAR_FROM_BLOCK, JAR_LOCAL, DECIMALS, STATE, plainError, short, stockByAddress } from "@/lib/jar";
import { useJarTx } from "@/lib/useJarTx";
import { useAttributedTx } from "@/lib/useAttributedTx";
import { useViewOnly, VIEW_ONLY_NOTE } from "@/lib/geo";
import JarArt, { colorFor } from "@/components/JarArt";
import { jarCoins, type JarCoin } from "@/lib/jarItems";
import { rich, useT } from "@/lib/i18n";

// The turnable 3D jar loads on its own, only on this page and only in the
// browser. Until it arrives, or where WebGL is missing, the flat jar stays.
const Jar3D = dynamic(() => import("@/components/Jar3D"), { ssr: false, loading: () => null });
import JarPhoto from "@/components/JarPhoto";
// Which jar to draw: the photo with coins laid in by code (default), or the
// turnable 3D one (kept as a fallback path, ?jar=3d).
const USE_3D = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("jar") === "3d";

type Jar = {
  token: `0x${string}`; recipient: `0x${string}`; creator: `0x${string}`;
  unlockAt: bigint; expiresAt: bigint; cap: bigint; total: bigint; state: number;
};
type Quote = {
  usd: string; at: number; tool: string | null;
  toAmount: string | null; toAmountMin: string | null; toAmountUSD: string | null;
  fromAmountWei: string; refPriceUSD?: number | null; refTime?: number | null; tx: { to: `0x${string}`; data: `0x${string}`; value?: string };
};
const QUOTE_TTL = 45_000;
type Entry = { who: `0x${string}`; amount: bigint; note: string; block: bigint };

const fmt = (v: bigint) => {
  const s = formatUnits(v, DECIMALS);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
};
// Always English and UTC: the page is English, and a judge in one time zone and
// a friend in another must read the same moment.
const when = (t: bigint) =>
  new Date(Number(t) * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
const money = (v: number) =>
  v < 0.995 ? `$${v.toFixed(2)}` : `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const BASESCAN = "https://basescan.org/address/";
const day = (t: bigint) => new Date(Number(t) * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const hour = (t: bigint) => new Date(Number(t) * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }) + " UTC";

export default function JarPage() {
  const { t } = useT();
  const { id: idParam } = useParams<{ id: string }>();
  const id = BigInt(idParam ?? "0");
  const { address, isConnected, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { connectWallet, walletPicker, hasBrowserWallet } = useWalletChoice();
  const pub = usePublicClient({ chainId: JAR_CHAIN.id });
  const send = useJarTx();
  const attributed = useAttributedTx();

  const [jar, setJar] = useState<Jar | null>(null);
  const [title, setTitle] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [refunded, setRefunded] = useState<Set<string>>(new Set());
  // Totals per person over every contribution. On mainnet the server sends
  // them separately, because the visible list is capped and must not decide
  // who still has a part to get back.
  const [totals, setTotals] = useState<Map<string, bigint> | null>(null);
  const [now, setNow] = useState<bigint>(0n);
  const [eligible, setEligible] = useState(true);
  const [mine, setMine] = useState(0n);
  const [balance, setBalance] = useState(0n);
  const [amount, setAmount] = useState("0.01");
  const [note, setNote] = useState("");
  const [usd, setUsd] = useState("1");
  // Live price for the buy, shown before the wallet asks to sign: how much of
  // the stock the ETH should get, the floor after slippage, and the route.
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [missing, setMissing] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [price, setPrice] = useState<number | null>(null);
  const [picked, setPicked] = useState<JarCoin | null>(null);
  // True once the contributions have been read, so the jar knows which coins
  // were already there and lets only new ones fall in.
  const [entriesReady, setEntriesReady] = useState(false);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => {
    try { const c = document.createElement("canvas"); setGl(!!(c.getContext("webgl2") || c.getContext("webgl"))); } catch { setGl(false); }
  }, []);
  // One coin per contribution, coloured like that person's dot in the list.
  const coins = useMemo(() => {
    const order: string[] = totals ? [...totals.keys()] : [];
    for (const e of entries) { const w = e.who.toLowerCase(); if (!order.includes(w)) order.push(w); }
    const colors = new Map(order.map((w, i) => [w, colorFor(i)]));
    const real = jarCoins(entries, refunded, colors);
    // Local development only: ?demo=N fills the jar with N pretend coins to
    // check the layout. Never active in a production build.
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
      const n = Number(new URLSearchParams(window.location.search).get("demo") ?? 0);
      for (let i = real.length; i < n; i++) real.push({ who: `0xdemo${i}`, color: colorFor(i), amount: 0n, note: "", index: 1000 + i });
    }
    return real;
  }, [entries, refunded, totals]);
  const [logo, setLogo] = useState<string | null>(null);
  const [isTest, setIsTest] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [hasWallet, setHasWallet] = useState(true);
  const [copied, setCopied] = useState(false);
  const viewOnly = useViewOnly();
  useEffect(() => {
    setHasWallet(Boolean((window as unknown as { ethereum?: unknown }).ethereum));
  }, []);

  const load = useCallback(async () => {
    if (!pub || !JAR_ADDRESS) return;
    const raw = (await pub.readContract({ address: JAR_ADDRESS, abi: JAR_ABI, functionName: "jars", args: [id] })) as readonly unknown[];
    const j: Jar = {
      token: raw[0] as `0x${string}`, recipient: raw[1] as `0x${string}`, creator: raw[2] as `0x${string}`,
      unlockAt: raw[3] as bigint, expiresAt: raw[4] as bigint, cap: raw[5] as bigint,
      total: raw[6] as bigint, state: Number(raw[7]),
    };
    if (j.token === "0x0000000000000000000000000000000000000000") { setMissing(true); return; }
    // A jar's state only moves forward (collecting, then opened or refunding),
    // so a lagging RPC node must not roll the page back after a confirmed tx.
    setJar((prev) => (prev && prev.state > j.state ? { ...j, state: prev.state } : j));
    const block = await pub.getBlock();
    setNow(block.timestamp);

    if (JAR_LOCAL) {
      // Local Hardhat node: no block range cap, read the events directly.
      const [created, contributed, refunds] = await Promise.all([
        pub.getContractEvents({ address: JAR_ADDRESS, abi: JAR_ABI, eventName: "JarCreated", args: { jarId: id }, fromBlock: JAR_FROM_BLOCK }),
        pub.getContractEvents({ address: JAR_ADDRESS, abi: JAR_ABI, eventName: "Contributed", args: { jarId: id }, fromBlock: JAR_FROM_BLOCK }),
        pub.getContractEvents({ address: JAR_ADDRESS, abi: JAR_ABI, eventName: "Refunded", args: { jarId: id }, fromBlock: JAR_FROM_BLOCK }),
      ]);
      setTitle((created[0]?.args.title as string) ?? `Jar #${id}`);
      setEntries(contributed.map((l) => ({
        who: l.args.contributor as `0x${string}`, amount: l.args.amount as bigint,
        note: (l.args.note as string) ?? "", block: l.blockNumber ?? 0n,
      })).reverse());
      setEntriesReady(true);
      setRefunded(new Set(refunds.map((l) => (l.args.contributor as string).toLowerCase())));
    } else {
      // Base mainnet: public RPCs cap log ranges, so the server reads the history.
      const r = await fetch(`/api/jar/${id}`, { cache: "no-store" });
      const h = await r.json();
      if (!r.ok) throw new Error(h.error ?? "Could not read the jar's history.");
      setTitle(h.title ?? `Jar #${id}`);
      setEntries((h.entries as { who: string; amount: string; note: string; block: string }[]).map((e) => ({
        who: e.who as `0x${string}`, amount: BigInt(e.amount), note: e.note, block: BigInt(e.block),
      })));
      setEntriesReady(true);
      setRefunded(new Set(h.refunded as string[]));
      setNames(h.names ?? {});
      setPrice(h.priceUSD ?? null);
      setLogo(h.logo ?? null);
      setIsTest(Boolean(h.test));
      setIsDemo(Boolean(h.demo));
      setTotals(new Map((h.owners as { who: string; amount: string }[]).map((o) => [o.who.toLowerCase(), BigInt(o.amount)])));
    }
    setEligible((await pub.readContract({ address: JAR_ADDRESS, abi: JAR_ABI, functionName: "isEligible", args: [id, j.recipient] })) as boolean);

    if (address) {
      setMine((await pub.readContract({ address: JAR_ADDRESS, abi: JAR_ABI, functionName: "shareOf", args: [id, address] })) as bigint);
      setBalance((await pub.readContract({ address: j.token, abi: ERC20_ABI, functionName: "balanceOf", args: [address] })) as bigint);
    }
  }, [pub, id, address]);

  useEffect(() => { load().catch((e) => setMsg({ ok: false, text: plainError(e) })); }, [load]);

  async function run(label: string, fn: () => Promise<void>, done: string) {
    setMsg(null); setStep(label);
    try { await fn(); setMsg({ ok: true, text: done }); }
    catch (e) { setMsg({ ok: false, text: plainError(e) }); }
    finally { setStep(null); await load().catch(() => {}); }
  }

  async function wait(h: `0x${string}`) { await pub!.waitForTransactionReceipt({ hash: h }); }

  // Public RPCs sit behind load balancers, so a read right after a receipt can
  // land on a node that has not seen that block yet. Ask again for up to 15 s
  // before deciding nothing changed. Seen live on 08.12: a purchase that did
  // arrive was reported as missing, and an opened jar still offered "Open".
  async function settle<T>(read: () => Promise<T>, ok: (v: T) => boolean, tries = 15): Promise<T> {
    let v = await read();
    for (let i = 1; i < tries && !ok(v); i++) {
      await new Promise((r) => setTimeout(r, 1000));
      v = await read();
    }
    return v;
  }
  const readState = async () => Number(((await pub!.readContract({ address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "jars", args: [id] })) as readonly unknown[])[7]);

  async function putIn(value: bigint) {
    if (!jar || !address || !pub) return;
    const allowance = (await pub.readContract({ address: jar.token, abi: ERC20_ABI, functionName: "allowance", args: [address, JAR_ADDRESS as `0x${string}`] })) as bigint;
    if (allowance < value) {
      setStep(t("Letting the jar take your share…"));
      await wait(await send({ address: jar.token, abi: ERC20_ABI, functionName: "approve", args: [JAR_ADDRESS, value] }));
    }
    setStep(t("Putting it in the jar…"));
    await wait(await send({ address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "contribute", args: [id, value, note.trim()] }));
  }

  const contribute = () => run(t("Preparing…"), async () => {
    const value = parseUnits(amount, DECIMALS);
    if (value <= 0n) throw new Error("ZeroAmount");
    if (value > balance) throw new Error(t("You hold {amount} of this stock. Buy some first, or put in less.", { amount: fmt(balance) }));
    await putIn(value);
  }, t("Done. Your part is in the jar, and it stays yours until the jar is opened."));

  const fetchQuote = useCallback(async (ticker: string, dollars: string, from: string): Promise<Quote> => {
    const r = await fetch(`/api/quote?ticker=${ticker}&usd=${Number(dollars)}&from=${from}`);
    const q = await r.json();
    if (!r.ok) throw new Error(q.error ?? "No route for this amount right now.");
    return { ...q, usd: dollars, at: Date.now() } as Quote;
  }, []);

  // Refresh the preview shortly after the amount stops changing.
  const jarToken = jar?.token;
  useEffect(() => {
    setQuote(null); setQuoteErr(null);
    if (JAR_LOCAL || !jarToken || !address || viewOnly !== false) return;
    const s = stockByAddress(jarToken);
    const n = Number(usd);
    if (!s || !(n >= 1 && n <= 25000)) return;
    let live = true;
    const t = setTimeout(() => {
      fetchQuote(s.ticker, usd, address).then(
        (q) => { if (live) setQuote(q); },
        (e) => { if (live) setQuoteErr(e instanceof Error ? e.message : "No price right now."); },
      );
    }, 600);
    return () => { live = false; clearTimeout(t); };
  }, [usd, address, jarToken, viewOnly, fetchQuote]);

  // Base only: pay in ETH, the quote route buys the stock, and the exact
  // amount that arrived goes into the jar. Not exercised on the local node.
  const buyAndContribute = () => run(t("Finding the best price…"), async () => {
    if (!jar || !address || !pub) return;
    const s = stockByAddress(jar.token);
    if (!s) throw new Error(t("This stock is not on our shelf."));
    // Sign exactly what the page showed, unless it is stale or for another amount.
    const q = quote && quote.usd === usd && Date.now() - quote.at < QUOTE_TTL ? quote : await fetchQuote(s.ticker, usd, address);
    setQuote(q);
    const before = balance;
    setStep(t("Buying the share…"));
    if (chainId !== JAR_CHAIN.id) await switchChainAsync({ chainId: JAR_CHAIN.id });
    // No dataRaw on purpose: Coinbase Wallet declares the dataSuffix capability
    // but the jar's first real purchase (tx 0x1bd6ab1d...91d5) landed without
    // the suffix. A plain transaction with the suffix already in data keeps it.
    await wait(await attributed.sendRaw({
      to: q.tx.to, data: q.tx.data, value: BigInt(q.tx.value ?? "0"),
    }));
    const after = await settle(
      async () => (await pub.readContract({ address: jar.token, abi: ERC20_ABI, functionName: "balanceOf", args: [address] })) as bigint,
      (b) => b > before,
    );
    const got = after - before;
    if (got <= 0n) throw new Error(t("The purchase did not arrive. Nothing was put in the jar."));
    await putIn(got);
  }, t("Bought and put in the jar. It stays yours until the jar is opened."));

  const openJar = () => run(t("Opening…"), async () => {
    await wait(await send({ address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "open", args: [id] }));
    if ((await settle(readState, (st) => st === 1)) === 1) setJar((p) => (p ? { ...p, state: 1 } : p));
  }, t("Opened. Everything in the jar is now in your wallet."));

  const enableRefunds = () => run(t("Switching the jar to returns…"), async () => {
    await wait(await send({ address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "enableRefunds", args: [id] }));
    if ((await settle(readState, (st) => st === 2)) === 2) setJar((p) => (p ? { ...p, state: 2 } : p));
  }, t("The jar now returns every part to the person who put it in."));

  const refundOne = (who: `0x${string}`) => run(t("Returning…"), async () => {
    await wait(await send({ address: JAR_ADDRESS as `0x${string}`, abi: JAR_ABI, functionName: "refund", args: [id, who] }));
  }, t("Returned to {who}.", { who: short(who) }));

  if (missing) return <main style={wrap}><h1>{t("No jar here")}</h1><p style={lead}>{rich(t("Check the link, or {link}."), { link: <a href="/jar">{t("start one")}</a> })}</p></main>;
  if (!jar) return <main style={wrap}><p style={lead}>{t("Loading the jar…")}</p></main>;

  const stock = stockByAddress(jar.token);
  // The contract accepts any token, so anyone could dress up a jar with a
  // look-alike coin. We only offer to put money into jars of stocks on our
  // own shelf, whose address and 8 decimals we checked against Base.
  if (!stock) {
    return (
      <main style={wrap}>
        <h1 style={{ fontSize: 28 }}>{t("Not a stock we recognise")}</h1>
        <p style={lead}>
          {t("This jar holds a token at {token} that is not one of the Coinbase tokenized stocks we list. It may be a look-alike. Do not put anything in it.", { token: jar.token })}
        </p>
        <a href="/jar" style={backLink}>{t("Start a jar with a real stock")}</a>
      </main>
    );
  }
  const owners = new Map<string, bigint>(totals ?? []);
  if (!totals) for (const e of entries) owners.set(e.who.toLowerCase(), (owners.get(e.who.toLowerCase()) ?? 0n) + e.amount);
  const state = STATE[jar.state];
  const isRecipient = address?.toLowerCase() === jar.recipient.toLowerCase();
  const beforeUnlock = now < jar.unlockAt;
  const expired = now >= jar.expiresAt;
  const canOpen = state === "Collecting" && !beforeUnlock && !expired && jar.total > 0n;
  const stuck = state === "Collecting" && (expired || !eligible);
  const canChip = state === "Collecting" && beforeUnlock && !expired && eligible;
  const pending = [...owners.keys()].filter((w) => !refunded.has(w));
  const link = typeof window !== "undefined" ? window.location.href : "";
  const busy = !!step;
  const nm = (a: string) => names[a.toLowerCase()] ?? short(a);
  const val = (raw: bigint) => (price == null ? null : (Number(raw) / 1e8) * price);
  const totalUsd = val(jar.total);
  const ownerList = [...owners.entries()];
  const colorOf = new Map(ownerList.map(([w], i) => [w, colorFor(i)]));
  const artState = state === "Opened" ? "opened" : state === "Refunding" ? "refunding" : "collecting";
  // On the paper tag a Basename reads as just its first part ("sirenamc"),
  // so it never breaks mid word; the full name stays in the heading.
  const tagName = (() => { const n = nm(jar.recipient); return n.endsWith(".eth") ? n.split(".")[0] : n; })();
  const tagInfo = { to: tagName, date: new Date(Number(jar.unlockAt) * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) };
  const walletLink = `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(link)}`;
  const copy = () => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <main style={wideWrap}>
      {walletPicker}
      <div className="sj-jargrid">
      <div className="sj-stage">
        <div className="jarstage" style={{ flex: "1 1 320px", maxWidth: 420, minWidth: 0, position: "relative" }}>
          {!USE_3D ? (
            <JarPhoto ready={entriesReady} coins={coins} state={artState} ticker={stock.ticker.replace(/c$/, "")} tag={tagInfo} onPick={setPicked} />
          ) : gl ? (
            <Jar3D coins={coins} state={artState} ticker={stock.ticker.replace(/c$/, "")} tag={tagInfo} onPick={setPicked} height={360} />
          ) : (
            <div style={{ padding: "18px 14px 6px", display: "flex", justifyContent: "center" }}>
              <JarArt bands={ownerList.map(([, a]) => ({ amount: Number(a) }))} state={artState} size={170} tag={tagInfo} />
            </div>
          )}
          <p className="mono" style={{ position: "absolute", left: 0, right: 0, bottom: 10, margin: 0, textAlign: "center", fontSize: 13, color: "var(--muted)", letterSpacing: 0.4, pointerEvents: "none" }}>
            {coins.length === 0
              ? ""
              : `${t(coins.length === 1 ? "{count} coin = {count} contribution" : "{count} coins = {count} contributions", { count: coins.length })} · ${USE_3D && gl ? t("drag to turn, tap a coin") : t("tap a coin")}`}
          </p>
          {picked && (
            <button type="button" onClick={() => setPicked(null)} style={{ position: "absolute", left: 12, right: 12, top: 12, textAlign: "left", font: "inherit", color: "var(--text)", background: "var(--card)", boxShadow: "var(--shadow)", border: "1px solid var(--line)", borderRadius: 14, padding: "10px 12px", cursor: "pointer" }}>
              <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: picked.color, marginRight: 8 }} />
              <b>{nm(picked.who)}</b>
              <span style={{ color: "var(--muted)" }}>
                {" "}{t("put in {amount}", { amount: val(picked.amount) != null ? t("{money} in {stock} today", { money: money(val(picked.amount)!), stock: stock.label }) : `${fmt(picked.amount)} ${stock.ticker}` })}
                {coins.filter((c) => c.who === picked.who).length > 1 ? ` · ${t("{count} contributions", { count: coins.filter((c) => c.who === picked.who).length })}` : ""}
              </span>
              {picked.note && <span style={{ display: "block", marginTop: 4, fontSize: 15, overflowWrap: "anywhere" }}>&ldquo;{picked.note}&rdquo;</span>}
            </button>
          )}
        </div>
        {coins.length === 0 && state === "Collecting" && <p style={{ ...small, textAlign: "center", margin: "6px 0 0" }}>{t("Empty so far. Be the first coin in the jar.")}</p>}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: "var(--gold)", margin: "0 0 10px" }}>
            {t("{stock} stock jar", { stock: stock.label })}{JAR_LOCAL ? ` · ${t("local test network")}` : ""}
          </p>
          <h1 className="serif" style={{ fontSize: "clamp(34px, 4.6vw, 48px)", lineHeight: 1.08, letterSpacing: "-0.02em", margin: "0 0 10px", overflowWrap: "anywhere" }}>
            {t("For {name}", { name: tagName })}
          </h1>
          <p style={{ ...small, margin: 0, overflowWrap: "anywhere" }}>
            {tagName !== nm(jar.recipient) ? `${nm(jar.recipient)} · ` : ""}{t("Started by {name}", { name: nm(jar.creator) })}
          </p>
          {title && title.trim().toLowerCase() !== "jar" && <p style={{ fontSize: 17, fontStyle: "italic", margin: "18px 0 0", paddingLeft: 14, borderLeft: "3px solid var(--line)", overflowWrap: "anywhere" }}>{title}</p>}
          <p style={{ ...small, fontSize: 17, margin: "18px 0 0", maxWidth: "52ch" }}>
            {t("A group gift in real {stock} stock. Chip in from 10 cents. {name} opens it on {date}, or everyone gets their own part back.", { stock: stock.label, name: tagName, date: tagInfo.date })}
          </p>
        </div>

      <dl className="sj-status">
        <div>
          <dt>{t("Inside")}</dt>
          <dd>
            {owners.size === 0 && state === "Collecting" ? t("Empty") : totalUsd != null ? money(totalUsd) : `${fmt(jar.total)} ${stock.ticker}`}
            <small>{owners.size === 0 ? t("no one yet") : `${owners.size} ${t(owners.size === 1 ? "person chipped in" : "people chipped in", { count: owners.size })}`}</small>
          </dd>
        </div>
        <div>
          <dt>{state === "Collecting" && beforeUnlock ? t("Opens") : t("status")}</dt>
          <dd>
            {state === "Opened" ? t("opened") : state === "Refunding" ? t("returning") : expired ? t("past its last day") : beforeUnlock ? day(jar.unlockAt) : t("ready to open")}
            {state === "Collecting" && beforeUnlock && <small>{hour(jar.unlockAt)}</small>}
          </dd>
        </div>
        {state === "Collecting" && (
          <div>
            <dt>{t("Refunds from")}</dt>
            <dd>{day(jar.expiresAt)}<small>{hour(jar.expiresAt)}</small></dd>
          </div>
        )}
      </dl>
      {state === "Opened" && <p style={{ ...small, fontSize: 17, margin: "16px 0 0" }}>{t("Opened by {name}. The stock is theirs now.", { name: nm(jar.recipient) })}</p>}
      {state === "Refunding" && <p style={{ ...small, fontSize: 17, margin: "16px 0 0" }}>{expired ? t("Nobody opened this jar by its last day, so every part goes back to whoever put it in. Nobody else can take it.") : t("This jar could not reach its recipient, so every part goes back to whoever put it in. Nobody else can take it.")}</p>}
      {state === "Collecting" && !eligible && <p style={{ ...small, color: "var(--gold)" }}>{t("The stock's own rules no longer allow sending it to this recipient.")}</p>}

      <div id="act" style={{ scrollMarginTop: 80 }} />
      {viewOnly !== false ? (
        viewOnly && (
          <section style={{ marginBottom: 8 }}>
            <p style={{ ...small, color: "var(--gold)", marginTop: 0 }}>{t(VIEW_ONLY_NOTE)}</p>
            <button onClick={copy} style={pillBtn}>{copied ? t("Link copied") : t("Copy link")}</button>
            <a href="/proof" style={{ ...pillBtn, marginLeft: 8, textDecoration: "none", display: "inline-block" }}>{t("See the proof")}</a>
          </section>
        )
      ) : !isConnected ? (
        <section style={{ ...card, marginTop: 24 }}>
          {canChip && (
            <>
              <h2 style={h2}>{t("Chip in")}</h2>
              <p style={{ ...small, margin: "0 0 18px" }}>{t("You pay in ETH on Base. The page buys {stock} stock and puts it in the jar.", { stock: stock.label })}</p>
            </>
          )}
          {!canChip ? (
            state !== "Opened" && owners.size > 0 && !(state === "Refunding" && pending.length === 0) && <button onClick={connectWallet} style={btn}>{state === "Refunding" ? t("Connect wallet to take your part back") : t("Connect wallet")}</button>
          ) : (hasWallet || hasBrowserWallet) ? (
            <button onClick={connectWallet} style={btn}>{t("Connect wallet to chip in")}</button>
          ) : (
            <>
              <a href={walletLink} style={{ ...btn, display: "inline-block", textDecoration: "none" }}>{t("Chip in with Coinbase Wallet")}</a>
              <button onClick={connectWallet} className="sj-textlink" style={{ background: "none", border: 0, marginLeft: 18, cursor: "pointer", font: "inherit", fontWeight: 600 }}>{t("Use another wallet")}</button>
            </>
          )}
          {!(canChip && owners.size <= 1) && <button onClick={copy} style={{ ...pillBtn, marginLeft: state === "Opened" ? 0 : 8 }}>{copied ? t("Link copied") : t("Copy link")}</button>}
          {canChip && <p style={{ ...small, fontSize: 13, margin: "14px 0 0" }}>
            {t("Two taps in your wallet: buy the stock, then put it in the jar. It stays yours until the jar is opened.")}
          </p>}
          {state === "Collecting" && (
            <details style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>{t("Is this jar for you?")}</summary>
              <p style={{ ...small, margin: "10px 0 0" }}>
                {t("It opens on {date} for the wallet {name}. On that day, come back to this page with that wallet (Coinbase Wallet or the Base app) and press Open. The stock lands in your wallet. Until then you don't need to do anything.", { date: when(jar.unlockAt), name: nm(jar.recipient) })}
              </p>
            </details>
          )}
        </section>
      ) : (
        <>
          {state === "Collecting" && beforeUnlock && eligible && (
            <section style={{ ...card, marginTop: 24 }}>
              <h2 style={h2}>{t("Chip in")}</h2>
              <label htmlFor="sj-note" style={label}>{t("A few words for them (stays on chain for good)")}</label>
              <input id="sj-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder={t("Happy birthday! For your first car")} style={input} />
              {!JAR_LOCAL && (
                <>
                  <label style={label}>{t("How much, in dollars (paid in ETH)")}</label>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {["0.25", "1", "5", "10"].map((v) => (
                      <button key={v} type="button" onClick={() => setUsd(v)}
                        style={{ ...pill, borderColor: usd === v ? "var(--text)" : "var(--line)", borderWidth: usd === v ? 2 : 1 }}>${v}</button>
                    ))}
                    <input value={usd} onChange={(e) => setUsd(e.target.value)} inputMode="decimal" aria-label={t("Other amount, in dollars")} style={{ ...input, marginBottom: 0, maxWidth: 110 }} />
                    <button onClick={buyAndContribute} disabled={busy} style={{ ...btn, opacity: busy ? 0.5 : 1 }}>{step ?? t("Buy {stock} and put it in", { stock: stock.label })}</button>
                  </div>
                  <QuoteLine quote={quote} err={quoteErr} usd={usd} ticker={stock.ticker} />
                  <p style={{ ...small, margin: "8px 0 20px" }}>{t("Two taps in your wallet: buy the stock, then put it in the jar. It stays yours until the jar is opened.")}</p>
                </>
              )}
              <details open={JAR_LOCAL}>
                <summary style={{ ...small, cursor: "pointer" }}>{t("Already hold {ticker}? Put it in directly", { ticker: stock.ticker })}</summary>
                <label style={{ ...label, marginTop: 12 }}>{t("How much of a share · you hold {amount}", { amount: fmt(balance) })}</label>
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" style={input} />
                <button onClick={contribute} disabled={busy} style={{ ...pillBtn, opacity: busy ? 0.5 : 1 }}>{step ?? t("Put it in")}</button>
              </details>
            </section>
          )}

          {isRecipient && canOpen && eligible && (
            <button onClick={openJar} disabled={busy} style={{ ...btn, background: "var(--green)", color: "#fff", marginBottom: 24 }}>
              {step ?? t("Open my jar")}
            </button>
          )}

          {stuck && (
            <button onClick={enableRefunds} disabled={busy} style={{ ...btn, marginBottom: 24 }}>{step ?? t("Return everyone's parts")}</button>
          )}

          {state === "Refunding" && pending.length > 0 && (
            <section style={{ marginBottom: 28 }}>
              <h2 style={h2}>{t("Returning parts")}</h2>
              <p style={small}>{t("Anyone can press these. The parts only ever go to the person who put them in.")}</p>
              {pending.map((w) => (
                <div key={w} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0" }}>
                  <span>{short(w)} · {fmt(owners.get(w) ?? 0n)}</span>
                  <button onClick={() => refundOne(w as `0x${string}`)} disabled={busy} style={pillBtn}>{t("Return")}</button>
                </div>
              ))}
            </section>
          )}

          {mine > 0n && state === "Collecting" && (
            <div style={{ ...card, borderColor: "var(--gold)" }}>
              <p style={{ margin: 0 }}>{rich(t("You're a co-owner of {title}: {amount}."), { title: <b>{title}</b>, amount: `${fmt(mine)} ${stock?.ticker ?? ""}` })}</p>
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button onClick={() => navigator.clipboard?.writeText(link)} style={pillBtn}>{t("Copy the jar link")}</button>
                <a href="/jar" style={{ ...pillBtn, textDecoration: "none" }}>{t("Start a jar for someone you know")}</a>
              </div>
            </div>
          )}
        </>
      )}

      {canChip && owners.size <= 1 && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", margin: "20px 0", padding: "16px 4px", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
          <div>
            <p style={{ fontSize: 17, fontWeight: 600, margin: "0 0 2px" }}>{owners.size === 0 ? t("Nobody has chipped in yet.") : t("Just started. One friend so far.")}</p>
            <p style={{ ...small, margin: 0 }}>{t("A jar fills up when the link goes round the family chat.")}</p>
          </div>
          <button onClick={copy} className="btn-ghost">{copied ? t("Link copied") : t("Copy link to invite")}</button>
        </div>
      )}

      {msg && <p style={{ marginTop: 12, color: msg.ok ? "var(--green)" : "#a3261b", lineHeight: 1.5 }}>{t(msg.text)}</p>}

      {!JAR_LOCAL && state === "Collecting" && (
        <p style={{ ...small, display: "flex", gap: 12, alignItems: "flex-start", margin: "20px 0" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none", marginTop: 2 }}>
            <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="none" stroke="var(--gold-fill)" strokeWidth="1.8" />
            <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="var(--gold-fill)" strokeWidth="1.8" />
          </svg>
          <span>
            <b style={{ color: "var(--text)" }}>{t("The jar holds the money, not us.")}</b>{" "}
            {t("Nobody can move it. If no one opens the jar by {date}, each part goes back to whoever put it in.", { date: day(jar.expiresAt) })}{" "}
            <a href="/proof">{t("Check it live")}</a>
          </span>
        </p>
      )}

      {entries.length > 0 && <h2 style={{ ...h2, marginTop: 32 }}>{t("Who chipped in")}</h2>}
      {entries.map((e, i) => {
        const v = val(e.amount);
        return (
          <div key={i} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: "1 1 auto" }}>
                <span style={{ width: 10, height: 10, borderRadius: 999, flex: "none", background: colorOf.get(e.who.toLowerCase()) ?? "var(--muted)" }} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nm(e.who)}</span>
              </span>
              <span className="mono" style={{ color: "var(--muted)", whiteSpace: "nowrap" }}>{v != null ? money(v) : `${fmt(e.amount)} ${stock.ticker}`}</span>
            </div>
            {e.note && <p style={{ margin: "6px 0 0 18px", fontSize: 15, overflowWrap: "anywhere" }}>&ldquo;{e.note}&rdquo;</p>}
          </div>
        );
      })}

      {!JAR_LOCAL && (
        <p style={{ ...small, marginTop: 32 }}>
          {rich(t("Every number on this page is read from Base. The jar contract is {verified} and has no owner or admin key. {proof}."), {
            verified: <a href={`${BASESCAN}${JAR_ADDRESS}#code`} target="_blank" rel="noreferrer">{t("open source and verified on Basescan")}</a>,
            proof: <a href="/proof">{t("How we prove it")}</a>,
          })}
        </p>
      )}
      {isDemo && (
        <p style={{ ...small, fontSize: 13, marginTop: 12 }}>
          {t("Demo jar: the builder made it so anyone can try a real chip-in. It will never be opened, so after its last day every part goes back to whoever put it in. Chip-ins from other wallets count as real use, the builder's own do not.")}
        </p>
      )}
      {isTest && (
        <p style={{ ...small, fontSize: 13, marginTop: 12 }}>
          {t("Test jar: the builder made it to check the live path. It is not counted as real use.")}
        </p>
      )}
      {state === "Collecting" && beforeUnlock && !expired && viewOnly === false && (
        <a href="#act" className="sj-sticky btn-cream">{t("Chip in for {name}", { name: tagName })}</a>
      )}
      </div>
      </div>
    </main>
  );
}

function QuoteLine({ quote, err, usd, ticker }: { quote: Quote | null; err: string | null; usd: string; ticker: string }) {
  const { t } = useT();
  const n = Number(usd);
  const box: React.CSSProperties = { ...small, margin: "10px 0 0", padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 12 };
  if (!(n >= 0.1 && n <= 25000)) return <p style={box}>{t("Enter between $0.10 and $25,000.")}</p>;
  if (err) return <p style={{ ...box, color: "var(--gold)" }}>{t("No price right now: {reason}", { reason: t(err) })}</p>;
  if (!quote || quote.usd !== usd || !quote.toAmount) return <p style={box}>{t("Getting a live price…")}</p>;
  const eth = Number(formatUnits(BigInt(quote.fromAmountWei), 18));
  const got = fmt(BigInt(quote.toAmount));
  const min = quote.toAmountMin ? fmt(BigInt(quote.toAmountMin)) : null;
  const worth = quote.toAmountUSD ? ` ${t("(about {money})", { money: money(Number(quote.toAmountUSD)) })}` : "";
  return (
    <p style={box} data-testid="quote-line">
      {rich(t("You pay {eth} ETH and should get {amount}{worth}."), { eth: eth.toPrecision(3), amount: <b style={{ color: "var(--text)" }}>{got} {ticker}</b>, worth })}
      {min && <> {t("At least {min} {ticker} after 1% slippage; if the price moves more, the swap is cancelled on chain and you keep your ETH (minus gas).", { min, ticker })}</>}
      {" "}{quote.tool ? t("Route: LI.FI via {tool}, on Base.", { tool: quote.tool }) : t("Route: LI.FI, on Base.")}
      <Premium quote={quote} usd={n} />
    </p>
  );
}

// How far the token's price right now sits from the real share's last price.
// Tokenized stocks trade around the clock; the share does not, so on nights
// and weekends the gap can grow. Said plainly before anyone signs.
function Premium({ quote, usd }: { quote: Quote; usd: number }) {
  const { t } = useT();
  if (!quote.refPriceUSD || !quote.toAmount) return null;
  const tokens = Number(formatUnits(BigInt(quote.toAmount), DECIMALS));
  if (!(tokens > 0)) return null;
  const per = usd / tokens;
  const gap = (per / quote.refPriceUSD - 1) * 100;
  const at = quote.refTime ? new Date(quote.refTime * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : t("last close");
  const vars = { pct: Math.abs(gap).toFixed(1), per: money(per), ref: money(quote.refPriceUSD), at };
  const line = Math.abs(gap) < 0.3
    ? t("About the same as the real share: you pay about {per} per share, Nasdaq price was {ref} ({at}).", vars)
    : gap > 0
      ? t("{pct}% above the real share: you pay about {per} per share, Nasdaq price was {ref} ({at}).", vars)
      : t("{pct}% below the real share: you pay about {per} per share, Nasdaq price was {ref} ({at}).", vars);
  return (
    <span style={{ display: "block", marginTop: 8, color: Math.abs(gap) >= 2 ? "var(--gold)" : "var(--muted)" }}>
      {line}
    </span>
  );
}

function Stat({ big, small: s }: { big: string; small: string }) {
  return <div><div className="mono" style={{ fontSize: 22, fontWeight: 600 }}>{big}</div><div style={{ color: "var(--muted)", fontSize: 13 }}>{s}</div></div>;
}

const wrap: React.CSSProperties = { maxWidth: 720, margin: "0 auto", padding: "28px 24px 24px" };
const wideWrap: React.CSSProperties = { maxWidth: 1180, margin: "0 auto", padding: "16px 24px 24px" };
const backLink: React.CSSProperties = { color: "var(--muted)", fontSize: 14 };
const lead: React.CSSProperties = { color: "var(--muted)", fontSize: 17, lineHeight: 1.55 };
const card: React.CSSProperties = { border: "none", borderRadius: 24, padding: 24, background: "var(--card)", boxShadow: "var(--shadow)", marginBottom: 20 };
const h2: React.CSSProperties = { fontSize: 22, margin: "0 0 6px", fontWeight: 600 };
const btn: React.CSSProperties = { background: "var(--cream)", color: "var(--ink)", border: "none", borderRadius: 999, padding: "14px 24px", fontSize: 16, fontWeight: 600 };
const pillBtn: React.CSSProperties = { background: "transparent", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 999, padding: "10px 16px", fontSize: 14 };
const label: React.CSSProperties = { display: "block", color: "var(--text)", fontSize: 15, fontWeight: 600, marginBottom: 10 };
const input: React.CSSProperties = { width: "100%", background: "var(--bg)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", fontSize: 17, marginBottom: 20 };
const pill: React.CSSProperties = { background: "var(--card)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 999, padding: "12px 18px", fontSize: 16, fontWeight: 600, cursor: "pointer" };
const small: React.CSSProperties = { color: "var(--muted)", fontSize: 15, lineHeight: 1.55 };
