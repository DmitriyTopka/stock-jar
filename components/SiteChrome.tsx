// Header and footer shared by the Stock Jar pages. The footer says plainly
// who runs this, what the contract can and cannot do, and who may not use it,
// so a stranger opening a jar link sees the same facts a judge does.

const JAR = process.env.NEXT_PUBLIC_JAR_ADDRESS ?? "";

export function SiteHeader() {
  return (
    <header style={bar}>
      <a href="/jar" style={brand} aria-label="Stock Jar home">
        <svg width="22" height="24" viewBox="0 0 22 24" aria-hidden="true">
          <rect x="4" y="1" width="14" height="4" rx="1.5" fill="#26282f" stroke="#8a8f98" strokeWidth="1.2" />
          <rect x="2" y="6" width="18" height="17" rx="5" fill="#141519" stroke="#8a8f98" strokeWidth="1.2" />
          <rect x="3" y="15" width="16" height="7" rx="3" fill="#4f8cff" />
          <rect x="3" y="12" width="16" height="3" fill="#4ade80" />
        </svg>
        <span>Stock Jar</span>
      </a>
      <nav style={{ display: "flex", gap: 18, fontSize: 14 }}>
        <a href="/jar" style={link}>Start a jar</a>
        <a href="/proof" style={link}>Proof</a>
        <a href="/shop" style={link}>Buy a share</a>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer style={foot}>
      <p style={{ margin: "0 0 8px" }}>
        Built on Base. The jar contract is{" "}
        <a href={`https://basescan.org/address/${JAR}#code`} target="_blank" rel="noreferrer" style={flink}>open source and verified</a>
        {" "}and has no owner or admin key: nobody, including us, can move what is in a jar.
      </p>
      <p style={{ margin: "0 0 8px", color: "var(--text)" }}>
        Stock Jar has no token and never will. Any token or airdrop using this name is not ours.
      </p>
      <p style={{ margin: "0 0 8px" }}>
        Stocks are Coinbase Tokenized Stocks on Base, available to eligible users outside the United States only.
        This is not investment advice, and this site never holds your funds or keys.
      </p>
      <p style={{ margin: 0 }}>
        Made by <a href="https://x.com/SirenaMC2" target="_blank" rel="noreferrer" style={flink}>@SirenaMC2</a> on X. Questions and bug reports welcome there.
      </p>
    </footer>
  );
}

const bar: React.CSSProperties = { maxWidth: 720, margin: "0 auto", padding: "20px 16px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" };
const brand: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 17, textDecoration: "none" };
const link: React.CSSProperties = { color: "var(--muted)", textDecoration: "none" };
const foot: React.CSSProperties = { maxWidth: 720, margin: "0 auto", padding: "28px 16px 48px", borderTop: "1px solid var(--line)", color: "var(--muted)", fontSize: 13, lineHeight: 1.6 };
const flink: React.CSSProperties = { color: "var(--text)" };
