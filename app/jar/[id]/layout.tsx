import type { Metadata } from "next";
import { jarLog } from "@/lib/jarLog";
import { basenames, readJar, stockMeta } from "@/lib/jarServer";

// The jar page itself is a client component, so its title and link-preview
// text are set here on the server. The preview image is opengraph-image.tsx.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    if (!/^\d{1,9}$/.test(id)) throw new Error("bad id");
    const jar = await readJar(BigInt(id));
    if (!jar) throw new Error("no jar");
    const [log, meta, names] = await Promise.all([jarLog(BigInt(id)), stockMeta(jar.token), basenames([jar.recipient])]);
    const who = names[jar.recipient.toLowerCase()] ?? "someone";
    const title = `${log.title ?? `Jar #${id}`} · Stock Jar`;
    // Amounts are in US dollars, paid with ETH; say the last day up front so
    // nobody has to open the page to learn when unopened money goes back.
    const lastDay = new Date(jar.expiresAt * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
    const description = `A jar of ${meta.label ?? "real"} stock for ${who}. ${log.owners.length} ${log.owners.length === 1 ? "person has" : "people have"} chipped in. Add yours from 10 US cents, paid with ETH on Base. Last day to open: ${lastDay} UTC. After it, everyone gets their own part back.`;
    return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
  } catch {
    return { title: "Stock Jar", description: "Chip in on real stock, together." };
  }
}

export default function JarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
