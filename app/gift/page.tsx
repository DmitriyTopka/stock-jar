"use client";

import { useEffect, useState } from "react";
import { useAccount, useConnect, usePublicClient, useSwitchChain } from "wagmi";
import { base } from "wagmi/chains";
import { keccak256, encodePacked, parseUnits, formatUnits } from "viem";
import { STOCKS, TRADEABLE } from "@/lib/tokens";
import { STOCK_GIFT_ADDRESS, STOCK_GIFT_ABI, ERC20_ABI, newSecret } from "@/lib/stockGift";
import { useAttributedTx } from "@/lib/useAttributedTx";

const DECIMALS = 8; // every Coinbase tokenized stock uses 8 decimals

export default function GiftPage() {
  const [ticker, setTicker] = useState(TRADEABLE[0].ticker);
  const [amount, setAmount] = useState("0.01");
  const [days, setDays] = useState(0);
  const [balances, setBalances] = useState<Record<string, bigint>>({});
  const [step, setStep] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const tx = useAttributedTx();
  const pub = usePublicClient();

  const stock = STOCKS.find((s) => s.ticker === ticker)!;

  useEffect(() => {
    if (!address || !pub) return;
    (async () => {
      const out: Record<string, bigint> = {};
      for (const s of TRADEABLE) {
        try {
          out[s.ticker] = (await pub.readContract({
            address: s.address, abi: ERC20_ABI, functionName: "balanceOf", args: [address],
          })) as bigint;
        } catch { out[s.ticker] = 0n; }
      }
      setBalances(out);
    })();
  }, [address, pub]);

  async function makeGift() {
    if (!address || !pub) return;
    setErr(null); setLink(null);
    try {
      if (chainId !== base.id) await switchChainAsync({ chainId: base.id });
      const value = parseUnits(amount, DECIMALS);
      if (value <= 0n) throw new Error("Amount must be above zero");
      if ((balances[ticker] ?? 0n) < value) {
        throw new Error(`You only hold ${formatUnits(balances[ticker] ?? 0n, DECIMALS)} ${ticker}`);
      }

      const allowance = (await pub.readContract({
        address: stock.address, abi: ERC20_ABI, functionName: "allowance",
        args: [address, STOCK_GIFT_ADDRESS],
      })) as bigint;

      if (allowance < value) {
        setStep("Approving the escrow to move your shares…");
        const h = await tx.writeContract({
          address: stock.address, abi: ERC20_ABI, functionName: "approve",
          args: [STOCK_GIFT_ADDRESS, value],
        });
        await pub.waitForTransactionReceipt({ hash: h });
      }

      const secret = newSecret();
      const id = keccak256(encodePacked(["bytes32"], [secret]));
      const unlockAt = BigInt(Math.floor(Date.now() / 1000) + days * 86400);

      setStep("Locking the gift…");
      const h2 = await tx.writeContract({
        address: STOCK_GIFT_ADDRESS, abi: STOCK_GIFT_ABI, functionName: "create",
        args: [id, stock.address, value, unlockAt],
      });
      await pub.waitForTransactionReceipt({ hash: h2 });

      setStep(null);
      setLink(`${window.location.origin}/claim#${secret.slice(2)}`);
    } catch (e: unknown) {
      setStep(null);
      setErr(e instanceof Error ? e.message.split("\n")[0] : "Something went wrong");
    }
  }

  return (
    <main style={{ maxWidth: 620, margin: "0 auto", padding: "48px 24px 80px" }}>
      <a href="/shop" style={{ color: "var(--muted)", fontSize: 14, textDecoration: "none" }}>← back to the shop</a>
      <h1 style={{ fontSize: 32, margin: "16px 0 8px" }}>Give a share away</h1>
      <p style={{ color: "var(--muted)", margin: "0 0 32px", fontSize: 16, lineHeight: 1.6 }}>
        Lock a piece of a company and send the link to anyone. They open it, they keep it.
        You can put it on a timer, so it opens on a birthday and not a day sooner.
      </p>

      {!isConnected ? (
        <button onClick={() => connect({ connector: connectors[0] })} style={btnPrimary}>Connect wallet</button>
      ) : (
        <>
          <label style={label}>Company</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 }}>
            {TRADEABLE.map((s) => (
              <button key={s.ticker} onClick={() => setTicker(s.ticker)}
                style={{ ...pill, borderColor: s.ticker === ticker ? "var(--blue)" : "var(--line)" }}>
                {s.label}
                <span style={{ color: "var(--muted)", marginLeft: 8, fontSize: 13 }}>
                  {formatUnits(balances[s.ticker] ?? 0n, DECIMALS).slice(0, 8)}
                </span>
              </button>
            ))}
          </div>

          <label style={label}>How much of a share</label>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" style={input} />

          <label style={label}>Opens in</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 28 }}>
            {[0, 1, 30, 365].map((d) => (
              <button key={d} onClick={() => setDays(d)}
                style={{ ...pill, borderColor: d === days ? "var(--blue)" : "var(--line)" }}>
                {d === 0 ? "right away" : d === 1 ? "1 day" : d === 30 ? "1 month" : "1 year"}
              </button>
            ))}
          </div>

          <button onClick={makeGift} disabled={!!step} style={{ ...btnPrimary, opacity: step ? 0.5 : 1 }}>
            {step ?? "Create the gift"}
          </button>
        </>
      )}

      {link && (
        <div style={{ marginTop: 28, padding: 20, border: "1px solid var(--green)", borderRadius: 16 }}>
          <p style={{ margin: "0 0 12px", color: "var(--green)", fontSize: 15 }}>The gift is locked. Send this link:</p>
          <code style={{ display: "block", wordBreak: "break-all", fontSize: 13, background: "var(--card)", padding: 12, borderRadius: 10 }}>{link}</code>
          <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 12, lineHeight: 1.6 }}>
            Treat this link like cash: whoever opens it can claim the gift. It is not stored
            anywhere, so we cannot resend it. If nobody claims it, you can take it back 30 days
            after it opens.
          </p>
        </div>
      )}
      {err && <p style={{ marginTop: 20, color: "#f87171", fontSize: 15 }}>{err}</p>}
    </main>
  );
}

const btnPrimary: React.CSSProperties = { background: "var(--blue)", color: "#fff", border: "none", borderRadius: 12, padding: "14px 22px", fontSize: 16, fontWeight: 600 };
const pill: React.CSSProperties = { background: "transparent", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 999, padding: "10px 18px", fontSize: 15 };
const label: React.CSSProperties = { display: "block", color: "var(--muted)", fontSize: 13, marginBottom: 10, textTransform: "uppercase", letterSpacing: 0.5 };
const input: React.CSSProperties = { width: "100%", background: "var(--card)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", fontSize: 17, marginBottom: 24 };
