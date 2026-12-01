"use client";

import { useEffect, useState } from "react";
import { useAccount, useConnect, usePublicClient, useSwitchChain } from "wagmi";
import { base } from "wagmi/chains";
import { keccak256, encodePacked, formatUnits } from "viem";
import { STOCKS } from "@/lib/tokens";
import { STOCK_GIFT_ADDRESS, STOCK_GIFT_ABI } from "@/lib/stockGift";
import { useAttributedTx } from "@/lib/useAttributedTx";

const DECIMALS = 8;

type Loaded = {
  token: string; giver: string; amount: bigint; unlockAt: bigint; claimed: boolean;
};

export default function ClaimPage() {
  const [secret, setSecret] = useState<`0x${string}` | null>(null);
  const [gift, setGift] = useState<Loaded | null | "missing">(null);
  const [busy, setBusy] = useState(false);
  const [hash, setHash] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const tx = useAttributedTx();
  const pub = usePublicClient();

  // The secret rides in the URL fragment, which browsers never send to a server.
  useEffect(() => {
    const raw = window.location.hash.replace(/^#/, "").trim();
    if (/^[0-9a-fA-F]{64}$/.test(raw)) setSecret(`0x${raw}` as `0x${string}`);
    else setGift("missing");
  }, []);

  useEffect(() => {
    if (!secret || !pub) return;
    (async () => {
      try {
        const id = keccak256(encodePacked(["bytes32"], [secret]));
        const g = (await pub.readContract({
          address: STOCK_GIFT_ADDRESS, abi: STOCK_GIFT_ABI, functionName: "gifts", args: [id],
        })) as [string, string, bigint, bigint, boolean];
        if (g[1] === "0x0000000000000000000000000000000000000000") setGift("missing");
        else setGift({ token: g[0], giver: g[1], amount: g[2], unlockAt: g[3], claimed: g[4] });
      } catch {
        setGift("missing");
      }
    })();
  }, [secret, pub]);

  async function claim() {
    if (!secret || !pub) return;
    setBusy(true); setErr(null);
    try {
      if (chainId !== base.id) await switchChainAsync({ chainId: base.id });
      const h = await tx.writeContract({
        address: STOCK_GIFT_ADDRESS, abi: STOCK_GIFT_ABI, functionName: "claim",
        args: [secret],
      });
      await pub.waitForTransactionReceipt({ hash: h });
      setHash(h);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message.split("\n")[0] : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (gift === "missing") {
    return (
      <main style={wrap}>
        <h1 style={{ fontSize: 26 }}>Nothing here</h1>
        <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>
          This link does not point at a gift. It may have been mistyped, cut short by a
          messenger, or already claimed and cleared.
        </p>
      </main>
    );
  }

  if (!gift) return <main style={wrap}><p style={{ color: "var(--muted)" }}>Opening the gift…</p></main>;

  const stock = STOCKS.find((s) => s.address.toLowerCase() === gift.token.toLowerCase());
  const opensAt = new Date(Number(gift.unlockAt) * 1000);
  const locked = Date.now() < opensAt.getTime();

  return (
    <main style={wrap}>
      <p style={{ color: "var(--muted)", fontSize: 15, margin: 0 }}>Someone gave you</p>
      <h1 style={{ fontSize: 40, margin: "10px 0 6px", letterSpacing: -1 }}>
        {formatUnits(gift.amount, DECIMALS).replace(/0+$/, "").replace(/\.$/, "")} of {stock?.label ?? "a share"}
      </h1>
      <p style={{ color: "var(--muted)", fontSize: 16, margin: "0 0 32px" }}>
        A real share, held onchain in your name once you take it.
      </p>

      {hash ? (
        <p style={{ fontSize: 17, margin: 0 }}>Collected.</p>
      ) : gift.claimed ? (
        <p style={{ color: "var(--muted)" }}>This gift has already been claimed.</p>
      ) : locked ? (
        <div style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 20 }}>
          <p style={{ margin: 0, fontSize: 17 }}>Opens {opensAt.toLocaleDateString()}</p>
          <p style={{ color: "var(--muted)", fontSize: 14, margin: "8px 0 0", lineHeight: 1.6 }}>
            Until then the shares sit in the escrow contract. Nobody can move them - not the
            giver, not us.
          </p>
        </div>
      ) : !isConnected ? (
        <button onClick={() => connect({ connector: connectors[0] })} style={btnPrimary}>
          Connect a wallet to keep it
        </button>
      ) : (
        <button onClick={claim} disabled={busy} style={{ ...btnPrimary, opacity: busy ? 0.5 : 1 }}>
          {busy ? "Confirm in your wallet…" : "Take the gift"}
        </button>
      )}

      {hash && (
        <p style={{ marginTop: 22, color: "var(--green)", fontSize: 15 }}>
          It is yours. <a href={`https://basescan.org/tx/${hash}`} target="_blank" rel="noreferrer">See it on Basescan</a>
        </p>
      )}
      {err && <p style={{ marginTop: 22, color: "#f87171", fontSize: 15 }}>{err}</p>}

      <footer style={{ marginTop: 48, paddingTop: 20, borderTop: "1px solid var(--line)", color: "var(--muted)", fontSize: 13, lineHeight: 1.7 }}>
        Held by escrow contract{" "}
        <a href={`https://basescan.org/address/${STOCK_GIFT_ADDRESS}`} target="_blank" rel="noreferrer">
          {STOCK_GIFT_ADDRESS.slice(0, 8)}…{STOCK_GIFT_ADDRESS.slice(-6)}
        </a>
        . It has no owner and no admin keys. Tokenized stocks are issued by Coinbase to eligible
        users outside the United States.
      </footer>
    </main>
  );
}

const wrap: React.CSSProperties = { maxWidth: 560, margin: "0 auto", padding: "72px 24px 80px" };
const btnPrimary: React.CSSProperties = { background: "var(--blue)", color: "#fff", border: "none", borderRadius: 12, padding: "16px 26px", fontSize: 17, fontWeight: 600 };
