import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Section } from "@/components/landing/landing-ui";
import { SITE_URL } from "@/lib/site";
import { LEGAL_DOCS } from "@/lib/legal-content";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "Legal",
  description: "Terms of service, privacy policy, data processing agreement, DPDP Act notice, AI transparency and security documents for MentionIndex, all in one place.",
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
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <Section full={false} className="pt-28">
        <Container className="max-w-3xl">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Legal</p>
          <h1 className="mt-3 text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[38px]">Legal and trust</h1>
          <p className="mt-3 text-[14.5px] text-text-muted">Everything about how we handle your data and what you agree to when using MentionIndex.</p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {ALL.map((d) => (
              <li key={d.path}>
                <Link href={d.path} className="block h-full surface-panel p-5 transition-colors hover:bg-canvas">
                  <p className="text-[15px] font-semibold text-text">{d.title}</p>
                  <p className="mt-1 text-[13px] text-text-muted">{d.short}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}
