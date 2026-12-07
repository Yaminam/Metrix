import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Section } from "@/components/landing/landing-ui";
import { compareEntries } from "@/lib/compare-content";
import { SITE_URL } from "@/lib/site";
import { breadcrumbNode, graph, metaDescription, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

const DESCRIPTION = metaDescription(
  "Guides for comparing AI visibility tools: what to check on engines, pricing, run control and evidence, and where MentionIndex fits for teams in India.",
);

export const metadata = {
  title: "Compare AI visibility tools",
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/compare` },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/compare`,
    title: "Compare AI visibility tools | MentionIndex",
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
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <main>
        <Section full={false} className="pt-28">
          <Container className="max-w-3xl">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Compare</p>
            <h1 className="mt-3 text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[38px]">
              Compare AI visibility tools
            </h1>
            <p className="mt-3 text-[14.5px] leading-relaxed text-text-muted">
              Practical checklists for choosing a tool that tracks how AI assistants mention your brand. Each guide lists what to check
              on any vendor and where MentionIndex fits.
            </p>
            <ul className="mt-8 grid gap-3">
              {entries.map((e) => (
                <li key={e.slug}>
                  <Link
                    href={`/compare/${e.slug}`}
                    className="block surface-panel p-5 transition-colors hover:bg-canvas"
                  >
                    <p className="text-[15px] font-semibold text-text">{e.title}</p>
                    <p className="mt-1 text-[13px] text-text-muted">{e.description}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Container>
        </Section>
      </main>
      <LandingFooter />
    </div>
  );
}
