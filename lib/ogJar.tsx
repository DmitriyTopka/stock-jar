import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { W, H, heap } from "@/lib/jarLayout";

// The jar photo with coins laid in, for link previews (X, Telegram, iMessage).
// Same photo, same coins and same layout as the page, so a pasted link shows
// the jar people will find when they click it.
const file = async (name: string, type: string) =>
  `data:${type};base64,${(await readFile(join(process.cwd(), "public/jar", name))).toString("base64")}`;

export async function JarPreview({ coins, ticker, opened, width, to, date }: {
  coins: number; ticker: string; opened: boolean; width: number; to?: string; date?: string;
}) {
  const k = width / W;
  const tick = ["AAPL", "NVDA", "META", "GOOGL"].includes(ticker) ? ticker : "AAPL";
  const [jar, coin] = await Promise.all([
    file(opened ? "jar-opened.jpg" : "jar-empty.jpg", "image/jpeg"),
    file(`coin-${tick}.png`, "image/png"),
  ]);
  const { out } = heap(opened ? 0 : Math.min(coins, 60));
  const order = out.map((p, i) => ({ p, i })).sort((a, b) => a.p.z - b.p.z || a.p.y - b.p.y);
  return (
    <div style={{ position: "relative", width, height: H * k, display: "flex", borderRadius: 28, overflow: "hidden" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={jar} width={width} height={H * k} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      {order.map(({ p, i }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={coin} width={p.w * k} height={p.w * k * 0.7} alt=""
          style={{ position: "absolute", left: (p.x - p.w / 2) * k, top: (p.y - p.w * 0.36) * k }} />
      ))}
      {to && (
        <div style={{ position: "absolute", left: 735 * k, top: 585 * k, width: 150 * k, display: "flex", flexDirection: "column", alignItems: "center", transform: "rotate(-13.5deg)", transformOrigin: "left top", color: "#2a241b" }}>
          <div style={{ fontSize: 26 * k * 1.9, fontStyle: "italic", fontFamily: "serif", textAlign: "center", lineHeight: 1.05, display: "flex" }}>{`For ${to.length > 12 ? to.slice(0, 11) + "…" : to}`}</div>
          {date && <div style={{ fontSize: 15 * k * 1.9, color: "#7a6a52", marginTop: 6 * k, display: "flex" }}>{date}</div>}
        </div>
      )}
    </div>
  );
}
