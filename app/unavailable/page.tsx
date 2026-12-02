import type { Metadata } from "next";

// What US visitors get instead of the app. When the blocked link was a jar,
// the page carries that jar's preview card (title and image only), so a jar
// link shared in X still renders its card for crawlers that fetch from the US.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ jar?: string }> }): Promise<Metadata> {
  const { jar } = await searchParams;
  if (jar && (jar === "home" || /^\d{1,9}$/.test(jar))) {
    const image = jar === "home" ? "/jar/opengraph-image" : `/jar/${jar}/opengraph-image`;
    return {
      title: "Stock Jar",
      openGraph: { title: "Stock Jar", images: [image] },
      twitter: { card: "summary_large_image", title: "Stock Jar", images: [image] },
    };
  }
  return { title: "Not available where you are" };
}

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
