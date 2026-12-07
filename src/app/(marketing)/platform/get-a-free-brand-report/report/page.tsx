import Link from "next/link";
import { redirect } from "next/navigation";
import { AppIcon, Wordmark } from "@/components/brand/logo";
import { ReportLoader } from "@/features/marketing/components/free-report/report-loader";
import { cleanDomain, nameFromDomain } from "@/features/marketing/components/free-report/teaser";
import { GRAIN } from "@/features/marketing/components/free-report/textures";
import { LogoMarquee } from "@/features/marketing/components/try-now/sections";

/**
 * Reached from the domain field on /platform/get-a-free-brand-report: a short "setting up your report" sequence,
 * then a sign-up dialog. The report itself runs once the visitor has an account (the domain is handed to
 * onboarding). Nothing is fetched or stored here.
 */

export const metadata = {
  title: "Your brand report",
  robots: { index: false, follow: false },
};

export default async function BrandReportPage(props: { searchParams: Promise<{ domain?: string }> }) {
  const { domain: raw } = await props.searchParams;
  const domain = cleanDomain(raw);
  if (!domain) redirect("/platform/get-a-free-brand-report#get-report");

  return (
    <div className="relative flex min-h-svh flex-col overflow-hidden bg-canvas">
      {/* Backdrop: soft colour washes under grain */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-[10%]"
        style={{
          backgroundImage:
            "radial-gradient(30% 35% at 92% 8%, color-mix(in srgb, var(--color-engine-gemini) 22%, transparent), transparent 70%), radial-gradient(28% 30% at 4% 96%, color-mix(in srgb, var(--color-engine-chatgpt) 16%, transparent), transparent 70%)",
          filter: "blur(30px)",
          willChange: "transform",
        }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.16] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />

      <header className="relative flex justify-center pt-8 pb-6 sm:pt-10">
        <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Metrix home">
          <AppIcon className="size-9" />
          <Wordmark className="text-[22px] text-text" />
        </Link>
      </header>

      <main className="relative flex flex-1 items-center px-4 pb-12 sm:px-6">
        <ReportLoader domain={domain} name={nameFromDomain(domain) || domain} />
      </main>

      {/* Same customer strip as /platform/try-now */}
      <div className="relative">
        <LogoMarquee />
      </div>

      <footer className="relative py-8 text-center text-[13px] text-text-muted">© {new Date().getFullYear()} Metrix. All rights reserved.</footer>
    </div>
  );
}
