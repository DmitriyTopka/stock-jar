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
    const description = `A jar of ${meta.label ?? "real"} stock for ${who}. ${log.owners.length} ${log.owners.length === 1 ? "person has" : "people have"} chipped in. Add yours from $1, paid in ETH on Base.`;
    return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
  } catch {
    return { title: "Stock Jar", description: "Chip in on real stock, together." };
  }
}

export default function JarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
