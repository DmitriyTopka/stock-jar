export default function Unavailable() {
  return (
    <main style={{ maxWidth: 520, margin: "18vh auto", padding: "0 24px", textAlign: "center" }}>
      <h1 style={{ fontSize: 28, marginBottom: 12 }}>Not available where you are</h1>
      <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>
        Coinbase Tokenized Stocks are issued to eligible users outside the United
        States only. We detected a US connection, so this app is closed to you.
        That is the rule of the asset, not a setting we can turn off.
      </p>
    </main>
  );
}
