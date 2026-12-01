import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Gift a Share",
  description: "Buy or gift a fraction of a real share. Onchain, in under a minute.",
  // Ownership proof for base.dev. The dashboard checks this tag on the live
  // domain before it hands over the Builder Code.
  other: { "base:app_id": "6a99ba897f2b4e033399e04e" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
