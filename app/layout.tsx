import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Fraunces, Geist, Geist_Mono, Lora } from "next/font/google";

// Only defines CSS variables; the Stock Jar theme (.sj) picks them up, the
// older Gift a Share pages keep their system font.
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["SOFT", "opsz"], display: "swap" });
// Fraunces has no Cyrillic, so Ukrainian and Russian headings use Lora.
const lora = Lora({ subsets: ["latin", "cyrillic"], variable: "--font-cyr", display: "swap" });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

const JAR_SITE = process.env.NEXT_PUBLIC_SITE === "jar";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://stockgift-pi.vercel.app"),
  title: JAR_SITE ? "Stock Jar" : "Gift a Share",
  twitter: { card: "summary_large_image" },
  description: JAR_SITE
    ? "Friends chip in to a jar of real tokenized stock. It opens on the day you pick."
    : "Buy or gift a fraction of a real share. Onchain, in under a minute.",
  // Ownership proof for base.dev. The dashboard checks this tag on the live
  // domain before it hands over the Builder Code.
  other: { "base:app_id": "6a99ba897f2b4e033399e04e" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${lora.variable} ${geist.variable} ${geistMono.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
