import { ImageResponse } from "next/og";
import { PALETTE } from "@/components/JarArt";

// Preview card for the Stock Jar front page link.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Stock Jar: chip in on real stock, together";

export default function Image() {
  const bands = [3, 2, 2, 1, 2];
  const total = bands.reduce((a, b) => a + b, 0);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0e0c0a", color: "#f2ebdd", padding: 64, fontFamily: "sans-serif", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginRight: 64 }}>
          <div style={{ width: 200, height: 26, borderRadius: 10, background: "#e8b04b", border: "4px solid #a39a8b", marginBottom: 14 }} />
          <div style={{ width: 260, height: 360, borderRadius: 48, border: "6px solid #a39a8b", display: "flex", flexDirection: "column-reverse", overflow: "hidden", background: "#14110d" }}>
            {bands.map((b, i) => <div key={i} style={{ width: "100%", height: (b / total) * 360 * 0.85, background: PALETTE[i] }} />)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontSize: 34, color: "#a39a8b", display: "flex" }}>Stock Jar · on Base</div>
          <div style={{ fontSize: 80, fontWeight: 700, lineHeight: 1.05, margin: "14px 0 28px", display: "flex" }}>Chip in on real stock, together.</div>
          <div style={{ fontSize: 32, color: "#d8cfbf", lineHeight: 1.35, display: "flex" }}>One jar for someone you love. It opens on their day. If it can&apos;t reach them, everyone takes their own part back.</div>
        </div>
      </div>
    ),
    size,
  );
}
