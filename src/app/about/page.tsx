import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { Container, Section } from "@/components/landing/landing-ui";
import { SITE_URL } from "@/lib/site";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "About",
  description: "MentionIndex is operated by Mobility Inclusive Private Limited in India to help brands measure how ChatGPT, Gemini, Claude, Perplexity and Grok mention them.",
  alternates: { canonical: `${SITE_URL}/about` },
};

export default function AboutPage() {
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({
      url: `${SITE_URL}/about`,
      name: "About MentionIndex",
      description: metadata.description,
      summary: "MentionIndex is operated by Mobility Inclusive Private Limited, New Delhi, India.",
    }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "About", path: "/about" },
    ]),
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <Section full={false} className="pt-28">
        <Container className="max-w-3xl">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Company</p>
          <h1 className="mt-3 text-[32px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[38px]">
            About MentionIndex
          </h1>

          <div className="mt-8 space-y-8 text-[14.5px] leading-relaxed text-text-muted">
            <section>
              <h2 className="text-[16px] font-semibold text-text">Where this comes from</h2>
              <p className="mt-2">
                MentionIndex is operated by Mobility Inclusive Private Limited, a company registered in India
                (New Delhi). The product is built for any customer to run independently, with their own data and
                their own control over who can see it.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Independence and data ownership</h2>
              <p className="mt-2">
                Your brand&apos;s history, checks and reports belong to your organisation. If you work with an
                agency, that access is explicit — granted through organisation roles or a scoped report
                link — not implicit because of where the product originated. See{" "}
                <Link href="/privacy" className="underline underline-offset-4 hover:text-text">
                  privacy
                </Link>{" "}
                for how that access is scoped.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Team and updates</h2>
              <p className="mt-2">
                MentionIndex is built by a small team. We write about AI search visibility, GEO and AEO on
                the{" "}
                <Link href="/blog" className="underline underline-offset-4 hover:text-text">
                  blog
                </Link>{" "}
                as we learn what actually moves the numbers — that&apos;s the best place to follow how the product and
                our thinking evolve.
              </p>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-text">Support</h2>
              <p className="mt-2">
                Questions, feedback, or something broken —{" "}
                <Link href="/contact" className="underline underline-offset-4 hover:text-text">
                  reach out
                </Link>
                . We read every message.
              </p>
            </section>
          </div>
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}
