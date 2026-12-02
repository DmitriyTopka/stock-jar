import { ImageResponse } from "next/og";
import { JarPreview } from "@/lib/ogJar";

// Preview card for the Stock Jar front page link: the same photo jar as the
// page, with three example coins.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Stock Jar: chip in on real stock, together";

export default async function Image() {
  const jar = await JarPreview({ coins: 3, ticker: "AAPL", opened: false, width: 404, to: "Masha", date: "Dec 24" });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#f4ead8", color: "#2a2118", padding: "56px 64px", fontFamily: "sans-serif", alignItems: "center" }}>
        <div style={{ display: "flex", marginRight: 56 }}>{jar}</div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontSize: 30, color: "#a46f1c", letterSpacing: 3, display: "flex" }}>STOCK JAR · ON BASE</div>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.04, margin: "14px 0 26px", display: "flex" }}>Chip in on real stock, together.</div>
          <div style={{ fontSize: 30, color: "#5d4f3c", lineHeight: 1.35, display: "flex" }}>One jar for someone you love. One coin for every friend. It opens on their day, or everyone takes their own part back.</div>
        </div>
      </div>
    ),
    size,
  );
}
