import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function ProofSection({ children }: { children: React.ReactNode }) {
  return (
    <div className="sj">
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
