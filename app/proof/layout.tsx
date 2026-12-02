import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { LangProvider } from "@/lib/i18n";

export default function ProofSection({ children }: { children: React.ReactNode }) {
  return (
    <div className="sj">
      <LangProvider>
        <SiteHeader />
        {children}
        <SiteFooter />
      </LangProvider>
    </div>
  );
}
