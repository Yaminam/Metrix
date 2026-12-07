import Link from "next/link";
import { MARKETED_ENGINES, ENGINE_META } from "@/lib/engines";
import { AppIcon, Wordmark } from "@/components/brand/logo";
import { Container } from "./landing-ui";
import { CookieSettingsLink } from "./cookie-settings-link";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "AI visibility tracking", href: "/product/visibility-tracking" },
      { label: "AI rank tracker", href: "/product/rank-tracker" },
      { label: "Brand monitoring", href: "/product/brand-monitoring" },
      { label: "Citation tracking", href: "/product/citation-tracking" },
      { label: "Share of voice", href: "/product/share-of-voice" },
      { label: "Competitor analysis", href: "/product/competitor-analysis" },
    ],
  },
  {
    title: "AI platforms",
    links: MARKETED_ENGINES.map((id) => ({ label: ENGINE_META[id].label, href: `/platforms/${id}` })),
  },
  {
    title: "Company",
    links: [
      { label: "Pricing", href: "/pricing" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "FAQ", href: "/#faq" },
      { label: "Blog", href: "/blog" },
      { label: "Compare", href: "/compare" },
      { label: "AI visibility checker", href: "/tools/ai-visibility-checker" },
      { label: "Contact", href: "/contact" },
      { label: "About", href: "/about" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Legal", href: "/legal" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Refund policy", href: "/refunds" },
      { label: "Delivery", href: "/delivery" },
      { label: "DPA", href: "/dpa" },
      { label: "DPDP Act", href: "/dpdp" },
      { label: "AI transparency", href: "/ai-transparency" },
      { label: "SOC 2 readiness", href: "/soc2-readiness" },
      { label: "Security", href: "/security" },
    ],
  },
];

export function LandingFooter({ isAuthenticated = false }: { isAuthenticated?: boolean }) {
  return (
    <footer className="border-t border-line bg-paper py-8 lg:py-14">
      <Container>
        <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-[1.4fr_repeat(4,1fr)] lg:gap-10">
          <div className="col-span-2 lg:col-span-1">
            <Link href="/" className="flex items-center gap-2.5">
              <AppIcon className="size-8" />
              <Wordmark className="text-[16px] text-text" />
            </Link>
            <p className="mt-4 hidden max-w-xs text-[13.5px] leading-relaxed text-text-muted lg:block">
              Your brand. Through the lens of AI. Track how ChatGPT, Gemini, Claude, Perplexity and Grok talk about you, and what to
              do about it.
            </p>
            <div className="mt-5 hidden flex-wrap items-center gap-3 lg:flex">
              <Link
                href={isAuthenticated ? "/dashboard" : "/signup"}
                className="inline-flex h-9 items-center rounded-full bg-text px-4 text-[13px] font-medium text-paper transition-opacity hover:opacity-90"
              >
                {isAuthenticated ? "Go to dashboard" : "Start free"}
              </Link>
              {!isAuthenticated && (
                <Link href="/login" className="text-[13px] font-medium text-text-muted transition-colors hover:text-text">
                  Log in
                </Link>
              )}
            </div>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">{col.title}</p>
              <ul className="mt-3 space-y-1.5 tiny:flex tiny:flex-wrap tiny:gap-x-3 tiny:gap-y-1 tiny:space-y-0 lg:mt-4 lg:space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-[13.5px] text-text-muted transition-colors hover:text-text">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-line pt-5 sm:flex-row lg:mt-12 lg:pt-6">
          <p className="text-[12.5px] text-text-faint">
            © {new Date().getFullYear()} MentionIndex · Be seen. Be considered.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className="hidden text-[12.5px] text-text-faint lg:block">Built for teams and agencies tracking brands across AI search.</p>
            <CookieSettingsLink />
          </div>
        </div>
        <p className="mt-4 text-center text-[11.5px] text-text-faint sm:text-left">
          This product includes GeoLite2 data created by MaxMind, available from{" "}
          <a href="https://www.maxmind.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-text">
            https://www.maxmind.com
          </a>
        </p>
      </Container>
    </footer>
  );
}
