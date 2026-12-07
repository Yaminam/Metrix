import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { ArrowUpRight } from "lucide-react";
import { Container, PageHero } from "@/features/marketing/components/landing-ui";
import { SITE_URL } from "@/config/site";
import { LEGAL_DOCS } from "@/content/legal";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "Legal",
  description: "Terms of service, privacy policy, data processing agreement, DPDP Act notice, AI transparency and security documents for Metrix, all in one place.",
  alternates: { canonical: `${SITE_URL}/legal` },
};

const ALL = [
  { path: "/privacy", title: "Privacy", short: "What we collect, why, and your rights." },
  ...LEGAL_DOCS.map((d) => ({ path: d.path, title: d.title, short: d.short })),
  { path: "/security", title: "Security", short: "How we protect your data." },
];

export default function LegalHub() {
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({ url: `${SITE_URL}/legal`, name: "Legal and trust", description: metadata.description }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Legal", path: "/legal" },
    ]),
  );
  return (
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <PageHero
        eyebrow="Legal"
        title="Legal and trust"
        lede="Everything about how we handle your data and what you agree to when using Metrix."
        narrow
      />
      <section className="mx-hairline border-t bg-paper py-14 md:py-20">
        <Container className="max-w-4xl">
          <ul className="grid gap-3 sm:grid-cols-2">
            {ALL.map((d, i) => (
              <li key={d.path}>
                <Link
                  href={d.path}
                  className="mx-card group flex h-full items-start gap-4 p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--mx-lift-shadow)]"
                >
                  <span className="pt-0.5 font-mono text-[12px] font-semibold text-signal-strong tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold tracking-[-0.01em] text-text">{d.title}</span>
                    <span className="mt-1 block text-[13.5px] leading-relaxed text-text-muted">{d.short}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-text-faint transition-colors group-hover:text-signal-strong" />
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </section>
      <LandingFooter />
    </div>
  );
}
