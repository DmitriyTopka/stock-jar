import { ImageResponse } from "next/og";
import { jarLog } from "@/lib/jarLog";
import { basenames, fmtUsd, readJar, stockMeta, usd } from "@/lib/jarServer";
import { PALETTE } from "@/components/JarArt";

// The card a jar link shows in X, Telegram and iMessage: who it's for, how much
// is inside, how many people chipped in and when it opens. Every pasted link is
// an invitation, so the card has to say what this is without a click.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 120;
export const alt = "A Stock Jar on Base";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let title = "Stock Jar", forWho = "", inside = "", people = 0, opens = "", stock = "stock", state = 0;
  let bands: number[] = [];
  try {
    if (/^\d{1,9}$/.test(id)) {
      const jar = await readJar(BigInt(id));
      if (jar) {
        const [log, meta] = await Promise.all([jarLog(BigInt(id)), stockMeta(jar.token)]);
        const names = await basenames([jar.recipient]);
        title = log.title ?? `Jar #${id}`;
        forWho = names[jar.recipient.toLowerCase()] ?? `${jar.recipient.slice(0, 6)}…${jar.recipient.slice(-4)}`;
        stock = meta.label ?? "stock";
        people = log.owners.length;
        bands = log.owners.map((o) => Number(o.amount));
        inside = fmtUsd(usd(jar.total, meta.priceUSD));
        state = jar.state;
        opens = new Date(jar.unlockAt * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      }
    }
  } catch {
    // Fall through to the generic card.
  }
  const total = bands.reduce((a, b) => a + b, 0);
  const fill = bands.length === 0 ? 0 : Math.min(0.9, 0.3 + bands.length * 0.12);
  const jarH = 360;
  const status = state === 1 ? "Opened" : state === 2 ? "Returned to everyone" : `Opens ${opens}`;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0a0b0d", color: "#f5f6f7", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginRight: 64 }}>
          <div style={{ width: 200, height: 26, borderRadius: 10, background: state === 1 ? "#4ade80" : "#26282f", border: "4px solid #8a8f98", marginBottom: 14 }} />
          <div style={{ width: 260, height: jarH, borderRadius: 48, border: "6px solid #8a8f98", display: "flex", flexDirection: "column-reverse", overflow: "hidden", background: "#141519" }}>
            {bands.map((b, i) => (
              <div key={i} style={{ width: "100%", height: total > 0 ? (b / total) * jarH * fill : 0, background: PALETTE[i % PALETTE.length] }} />
            ))}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
          <div style={{ fontSize: 30, color: "#8a8f98", display: "flex" }}>A jar of {stock} stock{forWho ? ` for ${forWho}` : ""}</div>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, margin: "12px 0 28px", display: "flex" }}>{title.slice(0, 40)}</div>
          <div style={{ display: "flex", gap: 48, fontSize: 34 }}>
            {inside && <div style={{ display: "flex", flexDirection: "column" }}><b>{inside}</b><span style={{ fontSize: 24, color: "#8a8f98" }}>inside</span></div>}
            <div style={{ display: "flex", flexDirection: "column" }}><b>{people}</b><span style={{ fontSize: 24, color: "#8a8f98" }}>{people === 1 ? "person chipped in" : "people chipped in"}</span></div>
            <div style={{ display: "flex", flexDirection: "column" }}><b>{status}</b><span style={{ fontSize: 24, color: "#8a8f98" }}>Base mainnet</span></div>
          </div>
          <div style={{ fontSize: 28, color: "#4f8cff", marginTop: 40, display: "flex" }}>Chip in from $1 · stockgift-pi.vercel.app</div>
        </div>
      </div>
    ),
    size,
  );
}
