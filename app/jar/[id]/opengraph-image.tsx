import { ImageResponse } from "next/og";
import { jarLog } from "@/lib/jarLog";
import { basenames, fmtUsd, readJar, stockMeta, usd } from "@/lib/jarServer";
import { JarPreview } from "@/lib/ogJar";

// The card a jar link shows in X, Telegram and iMessage: who it's for, how much
// is inside, how many people chipped in and when it opens. Every pasted link is
// an invitation, so the card has to say what this is without a click.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 120;
export const alt = "A Stock Jar on Base";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let title = "Stock Jar", forWho = "", inside = "", people = 0, opens = "", lastDay = "", stock = "stock", state = 0;
  let bands: number[] = [];
  let coins = 0, ticker = "AAPL";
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
        coins = log.entries.filter((e) => !log.refunded.includes(e.who.toLowerCase())).length;
        ticker = (meta.ticker ?? "AAPLc").replace(/c$/, "");
        inside = fmtUsd(usd(jar.total, meta.priceUSD));
        state = jar.state;
        opens = new Date(jar.unlockAt * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
        lastDay = new Date(jar.expiresAt * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC";
      }
    }
  } catch {
    // Fall through to the generic card.
  }
  const status = state === 1 ? "Opened" : state === 2 ? "Returned to everyone" : `Opens ${opens}`;
  const jarArt = await JarPreview({ coins, ticker, opened: state === 1, width: 404, to: forWho.endsWith(".eth") ? forWho.split(".")[0] : forWho, date: opens });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#f4ead8", color: "#2a2118", padding: "56px 64px", fontFamily: "sans-serif", alignItems: "center" }}>
        <div style={{ display: "flex", marginRight: 56 }}>{jarArt}</div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1 }}>
          <div style={{ fontSize: 28, color: "#a46f1c", letterSpacing: 3, display: "flex" }}>{`${stock} STOCK JAR`.toUpperCase()}</div>
          <div style={{ fontSize: 64, fontWeight: 600, lineHeight: 1.05, margin: "12px 0 10px", display: "flex" }}>{forWho ? `For ${forWho}`.slice(0, 34) : title.slice(0, 34)}</div>
          <div style={{ fontSize: 30, color: "#5d4f3c", margin: "0 0 26px", display: "flex" }}>{forWho && title.trim().toLowerCase() !== "jar" && title !== "Stock Jar" ? `“${title.slice(0, 48)}”` : "Friends chip in on real stock together"}</div>
          <div style={{ display: "flex", gap: 48, fontSize: 34 }}>
            {inside && <div style={{ display: "flex", flexDirection: "column" }}><b>{inside}</b><span style={{ fontSize: 24, color: "#7a6b55" }}>inside</span></div>}
            <div style={{ display: "flex", flexDirection: "column" }}><b>{coins}</b><span style={{ fontSize: 24, color: "#7a6b55" }}>{coins === 1 ? "coin in the jar" : "coins in the jar"}</span></div>
            <div style={{ display: "flex", flexDirection: "column" }}><b>{status}</b><span style={{ fontSize: 24, color: "#7a6b55" }}>Base mainnet</span></div>
          </div>
          <div style={{ fontSize: 28, color: "#a46f1c", marginTop: 40, display: "flex", flexDirection: "column" }}>
            <span>Chip in from 10 cents, paid with ETH</span>
            <span style={{ fontSize: 24, color: "#7a6b55", marginTop: 6 }}>{state === 0 && lastDay ? `Last day to open: ${lastDay}` : "stockgift-pi.vercel.app"}</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
