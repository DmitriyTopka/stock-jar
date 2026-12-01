import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export default function JarSection({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
