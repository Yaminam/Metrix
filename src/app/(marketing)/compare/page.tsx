import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { ArrowUpRight } from "lucide-react";
import { Container, PageHero } from "@/features/marketing/components/landing-ui";
import { compareEntries } from "@/content/compare";
import { SITE_URL } from "@/config/site";
import { breadcrumbNode, graph, metaDescription, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

const DESCRIPTION = metaDescription(
  "Guides for comparing AI visibility tools: what to check on engines, pricing, run control and evidence, and where Metrix fits for teams in India.",
);

export const metadata = {
  title: "Compare AI visibility tools",
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/compare` },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/compare`,
    title: "Compare AI visibility tools | Metrix",
    description: DESCRIPTION,
    locale: "en_IN",
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
};

export default function CompareIndexPage() {
  const entries = compareEntries();
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({ url: `${SITE_URL}/compare`, name: "Compare AI visibility tools", description: DESCRIPTION }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Compare", path: "/compare" },
    ]),
  );
  return (
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <main>
        <PageHero
          eyebrow="Compare"
          title="Compare AI visibility tools"
          lede="Practical checklists for choosing a tool that tracks how AI assistants mention your brand. Each guide lists what to check on any vendor and where Metrix fits."
          narrow
        />
        <section className="mx-hairline border-t bg-paper py-14 md:py-20">
          <Container className="max-w-3xl">
            <ul className="grid gap-3">
              {entries.map((e, i) => (
                <li key={e.slug}>
                  <Link
                    href={`/compare/${e.slug}`}
                    className="mx-card group flex items-start gap-5 p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[var(--mx-lift-shadow)]"
                  >
                    <span className="pt-1 font-mono text-[12px] font-semibold text-signal-strong tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-[18px] font-bold tracking-[-0.02em] text-text">{e.title}</span>
                      <span className="mt-1.5 block text-[14px] leading-relaxed text-text-muted">{e.description}</span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-text-faint transition-colors group-hover:text-signal-strong" />
                  </Link>
                </li>
              ))}
            </ul>
          </Container>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
