"use client";
// Header and footer shared by the Stock Jar pages. The footer says plainly
// who runs this, what the contract can and cannot do, and who may not use it,
// so a stranger opening a jar link sees the same facts a judge does.

import { useEffect, useRef, useState } from "react";
import { LANGS, useT } from "@/lib/i18n";

const JAR = process.env.NEXT_PUBLIC_JAR_ADDRESS ?? "";
const SCAN = `https://basescan.org/address/${JAR}#code`;

function Mark() {
  return (
    <svg width="22" height="26" viewBox="0 0 22 26" aria-hidden="true">
      <rect x="5" y="1" width="12" height="4" rx="1.5" fill="#c8952f" />
      <rect x="2.5" y="6" width="17" height="18.5" rx="5" fill="rgba(255,255,255,0.5)" stroke="#2a2118" strokeOpacity="0.6" strokeWidth="1.2" />
      <rect x="3.6" y="16" width="14.8" height="7.4" rx="3.4" fill="#c9785b" />
      <rect x="3.6" y="12.5" width="14.8" height="3.6" fill="#8fb39a" />
    </svg>
  );
}

export function SiteHeader() {
  const { t } = useT();
  return (
    <header className="wrapx" style={bar}>
      <a href="/jar" style={brand} aria-label={t("Stock Jar home")}>
        <Mark />
        <span className="serif" style={{ fontSize: 21, whiteSpace: "nowrap" }}>Stock Jar</span>
      </a>
      <nav className="navx" style={{ display: "flex", fontSize: 14.5, alignItems: "center" }}>
        <a href="/jar#how" className="hide-sm">{t("How it works")}</a>
        <a href="/proof" className="hide-xs">{t("Proof")}</a>
        <LangPicker />
        <a href="/jar#start" className="btn-ghost" style={{ padding: "8px 16px", color: "var(--text)", whiteSpace: "nowrap" }}>{t("Start a jar")}</a>
      </nav>
    </header>
  );
}

// Small button with the current language code; the list opens under it.
function LangPicker() {
  const { t, lang, setLang } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const cur = LANGS.find((l) => l.code === lang) ?? LANGS[0];
  return (
    <div ref={box} style={{ position: "relative" }}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        aria-label={t("Language: {name}", { name: cur.name })} style={langBtn}>
        {cur.short}
        <svg width="9" height="6" viewBox="0 0 9 6" aria-hidden="true" style={{ marginLeft: 5 }}><path d="M1 1l3.5 3.5L8 1" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
      </button>
      {open && (
        <ul role="listbox" aria-label={t("Language")} style={langList}>
          {LANGS.map((l) => (
            <li key={l.code} role="option" aria-selected={l.code === lang}>
              <button type="button" lang={l.code} onClick={() => { setLang(l.code); setOpen(false); }}
                style={{ ...langItem, fontWeight: l.code === lang ? 650 : 450, color: l.code === lang ? "var(--text)" : "var(--muted)" }}>
                <span className="mono" style={{ fontSize: 11.5, width: 22, display: "inline-block" }}>{l.short}</span>{l.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SiteFooter() {
  const { t } = useT();
  return (
    <footer style={{ borderTop: "1px solid var(--line)", marginTop: 72 }}>
      <div className="wrapx fcols" style={{ padding: "40px 24px 56px", color: "var(--muted)", fontSize: 13.5, lineHeight: 1.65 }}>
        <div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", color: "var(--text)", marginBottom: 12 }}>
            <Mark /><span className="serif" style={{ fontSize: 18 }}>Stock Jar</span>
          </div>
          <p style={{ margin: "0 0 10px", maxWidth: "46ch" }}>
            {t("Built on Base. The jar contract has no owner and no admin key: nobody, including the person who built it, can move what is in a jar.")}
          </p>
          <p style={{ margin: "0 0 10px", maxWidth: "46ch" }}>
            {t("Stocks are Coinbase Tokenized Stocks (AAPLc and others), available to eligible people outside the United States. Not investment advice. This site never holds your money or your keys. Stock Jar has no token.")}
          </p>
        </div>
        <div>
          <p style={fhead}>{t("Check it")}</p>
          <a href={SCAN} target="_blank" rel="noreferrer" style={flink}>{t("Contract on Basescan")}</a>
          <a href="/proof" style={flink}>{t("Live proof")}</a>
          <a href={`https://repo.sourcify.dev/8453/${JAR}`} target="_blank" rel="noreferrer" style={flink}>{t("Source on Sourcify")}</a>
        </div>
        <div>
          <p style={fhead}>{t("Talk to the builder")}</p>
          <a href="https://x.com/SirenaMC2" target="_blank" rel="noreferrer" style={flink}>{t("{handle} on X", { handle: "@SirenaMC2" })}</a>
          <a href="https://farcaster.xyz/sirenamc" target="_blank" rel="noreferrer" style={flink}>Farcaster</a>
          <a href="/shop" style={flink}>{t("Gift a single share")}</a>
        </div>
      </div>
    </footer>
  );
}

const bar: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, paddingTop: 22, paddingBottom: 6 };
const brand: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "var(--text)" };
const fhead: React.CSSProperties = { margin: "4px 0 10px", color: "var(--text)", fontSize: 12, textTransform: "uppercase", letterSpacing: 1.2 };
const flink: React.CSSProperties = { display: "block", color: "var(--muted)", textDecoration: "none", marginBottom: 7 };
const langBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", background: "transparent", color: "var(--muted)", border: "1px solid var(--line)", borderRadius: 999, padding: "6px 10px", font: "inherit", fontSize: 12.5, letterSpacing: 0.6, cursor: "pointer" };
const langList: React.CSSProperties = { position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 20, listStyle: "none", margin: 0, padding: 6, minWidth: 158, background: "var(--card)", border: "1px solid var(--line)", borderRadius: 14, boxShadow: "var(--shadow)" };
const langItem: React.CSSProperties = { display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", borderRadius: 9, padding: "8px 10px", font: "inherit", fontSize: 14, cursor: "pointer" };
