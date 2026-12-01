import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function ProofSection({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
