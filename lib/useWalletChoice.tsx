"use client";

import { useState } from "react";
import { useConnect, type Connector } from "wagmi";
import { useT } from "./i18n";

/**
 * Connect any EVM wallet. Browser wallets announce themselves (EIP-6963:
 * MetaMask, Rabby, Phantom, OKX, Trust, Coinbase extension and the rest), and
 * wagmi turns each into its own connector. One of them connects straight away;
 * several get a short list to pick from. With none announced we try whatever
 * sits on window.ethereum (in-app browsers of mobile wallets), and only then
 * the Coinbase Wallet popup, which some regions cannot load.
 */
export function useWalletChoice() {
  const { t } = useT();
  const { connect, connectors } = useConnect();
  const [open, setOpen] = useState(false);

  const announced = () => connectors.filter((c) => c.type === "injected" && c.id !== "injected");
  const fallback = (): Connector => {
    const hasEthereum = typeof window !== "undefined" && Boolean((window as unknown as { ethereum?: unknown }).ethereum);
    return (hasEthereum && connectors.find((c) => c.id === "injected")) || connectors.find((c) => c.type === "coinbaseWallet") || connectors[0];
  };
  const coinbase = connectors.find((c) => c.type === "coinbaseWallet");

  const connectWallet = () => {
    const list = announced();
    if (list.length > 1) return setOpen(true);
    connect({ connector: list[0] ?? fallback() });
  };

  const pick = (c: Connector) => { setOpen(false); connect({ connector: c }); };

  const walletPicker = open ? (
    <div role="dialog" aria-label={t("Choose a wallet")} onClick={() => setOpen(false)}
      style={{ position: "fixed", inset: 0, background: "rgba(20,14,8,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 18, padding: 22, width: "100%", maxWidth: 360 }}>
        <p style={{ margin: "0 0 14px", fontWeight: 600, fontSize: 17 }}>{t("Choose a wallet")}</p>
        {[...announced(), ...(coinbase ? [coinbase] : [])].map((c) => (
          <button key={c.uid} onClick={() => pick(c)}
            style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", background: "var(--card-hover)", color: "var(--text)", border: "1px solid var(--line)", borderRadius: 12, padding: "12px 14px", marginBottom: 8, fontSize: 15, cursor: "pointer" }}>
            {c.icon ? <img src={c.icon} alt="" width={24} height={24} style={{ borderRadius: 6 }} /> : <span style={{ width: 24 }} />}
            {c.name}
          </button>
        ))}
        <button onClick={() => setOpen(false)} style={{ background: "none", border: 0, color: "var(--muted)", marginTop: 6, cursor: "pointer", font: "inherit" }}>{t("Cancel")}</button>
      </div>
    </div>
  ) : null;

  /** Any browser wallet at all: announced ones or a bare window.ethereum. */
  const hasBrowserWallet = announced().length > 0 || (typeof window !== "undefined" && Boolean((window as unknown as { ethereum?: unknown }).ethereum));

  return { connectWallet, walletPicker, hasBrowserWallet };
}
