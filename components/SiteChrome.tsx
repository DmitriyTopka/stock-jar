// Header and footer shared by the Stock Jar pages. The footer says plainly
// who runs this, what the contract can and cannot do, and who may not use it,
// so a stranger opening a jar link sees the same facts a judge does.

const JAR = process.env.NEXT_PUBLIC_JAR_ADDRESS ?? "";
const SCAN = `https://basescan.org/address/${JAR}#code`;

function Mark() {
  return (
    <svg width="22" height="26" viewBox="0 0 22 26" aria-hidden="true">
      <rect x="5" y="1" width="12" height="4" rx="1.5" fill="#e8b04b" />
      <rect x="2.5" y="6" width="17" height="18.5" rx="5" fill="rgba(242,235,221,0.06)" stroke="#f2ebdd" strokeOpacity="0.7" strokeWidth="1.2" />
      <rect x="3.6" y="16" width="14.8" height="7.4" rx="3.4" fill="#c9785b" />
      <rect x="3.6" y="12.5" width="14.8" height="3.6" fill="#8fb39a" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="wrapx" style={bar}>
      <a href="/jar" style={brand} aria-label="Stock Jar home">
        <Mark />
        <span className="serif" style={{ fontSize: 21 }}>Stock Jar</span>
      </a>
      <nav className="navx" style={{ display: "flex", gap: 22, fontSize: 14.5, alignItems: "center" }}>
        <a href="/jar#how" className="hide-sm">How it works</a>
        <a href="/proof">Proof</a>
        <a href="/jar#start" className="btn-ghost" style={{ padding: "8px 16px", color: "var(--text)" }}>Start a jar</a>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer style={{ borderTop: "1px solid var(--line)", marginTop: 72 }}>
      <div className="wrapx fcols" style={{ padding: "40px 24px 56px", color: "var(--muted)", fontSize: 13.5, lineHeight: 1.65 }}>
        <div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", color: "var(--text)", marginBottom: 12 }}>
            <Mark /><span className="serif" style={{ fontSize: 18 }}>Stock Jar</span>
          </div>
          <p style={{ margin: "0 0 10px", maxWidth: "46ch" }}>
            Built on Base. The jar contract has no owner and no admin key: nobody, including the person who
            built it, can move what is in a jar.
          </p>
          <p style={{ margin: "0 0 10px", maxWidth: "46ch" }}>
            Stocks are Coinbase Tokenized Stocks (AAPLc and others), available to eligible people outside the
            United States. Not investment advice. This site never holds your money or your keys. Stock Jar has no token.
          </p>
        </div>
        <div>
          <p style={fhead}>Check it</p>
          <a href={SCAN} target="_blank" rel="noreferrer" style={flink}>Contract on Basescan</a>
          <a href="/proof" style={flink}>Live proof</a>
          <a href={`https://repo.sourcify.dev/8453/${JAR}`} target="_blank" rel="noreferrer" style={flink}>Source on Sourcify</a>
        </div>
        <div>
          <p style={fhead}>Talk to the builder</p>
          <a href="https://x.com/SirenaMC2" target="_blank" rel="noreferrer" style={flink}>@SirenaMC2 on X</a>
          <a href="https://farcaster.xyz/sirenamc" target="_blank" rel="noreferrer" style={flink}>Farcaster</a>
          <a href="/shop" style={flink}>Gift a single share</a>
        </div>
      </div>
    </footer>
  );
}

const bar: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, paddingTop: 22, paddingBottom: 6 };
const brand: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "var(--text)" };
const fhead: React.CSSProperties = { margin: "4px 0 10px", color: "var(--text)", fontSize: 12, textTransform: "uppercase", letterSpacing: 1.2 };
const flink: React.CSSProperties = { display: "block", color: "var(--muted)", textDecoration: "none", marginBottom: 7 };
