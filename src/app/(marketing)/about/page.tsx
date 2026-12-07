import { jsonLdString } from "@/lib/jsonld";
import Link from "next/link";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { DocPage } from "@/features/marketing/components/landing-ui";
import { SITE_URL } from "@/config/site";
import { breadcrumbNode, graph, organizationNode, webPageNode, websiteNode } from "@/lib/seo";

export const metadata = {
  title: "About",
  description: "Metrix is operated by Mobility Inclusive Private Limited in India to help brands measure how ChatGPT, Gemini, Claude, Perplexity and Grok mention them.",
  alternates: { canonical: `${SITE_URL}/about` },
};

export default function AboutPage() {
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    webPageNode({
      url: `${SITE_URL}/about`,
      name: "About Metrix",
      description: metadata.description,
      summary: "Metrix is operated by Mobility Inclusive Private Limited, New Delhi, India.",
    }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "About", path: "/about" },
    ]),
  );

  return (
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <DocPage eyebrow="Company" title="About Metrix">
        <section>
          <h2>Where this comes from</h2>
          <p>
            Metrix is operated by Mobility Inclusive Private Limited, a company registered in India
            (New Delhi). The product is built for any customer to run independently, with their own data and
            their own control over who can see it.
          </p>
        </section>

        <section>
          <h2>Independence and data ownership</h2>
          <p>
            Your brand&apos;s history, checks and reports belong to your organisation. If you work with an
            agency, that access is explicit — granted through organisation roles or a scoped report
            link — not implicit because of where the product originated. See{" "}
            <Link href="/privacy">
              privacy
            </Link>{" "}
            for how that access is scoped.
          </p>
        </section>

        <section>
          <h2>Team and updates</h2>
          <p>
            Metrix is built by a small team. We write about AI search visibility, GEO and AEO on
            the{" "}
            <Link href="/blog">
              blog
            </Link>{" "}
            as we learn what actually moves the numbers — that&apos;s the best place to follow how the product and
            our thinking evolve.
          </p>
        </section>

        <section>
          <h2>Support</h2>
          <p>
            Questions, feedback, or something broken —{" "}
            <Link href="/contact">
              reach out
            </Link>
            . We read every message.
          </p>
        </section>
      </DocPage>
      <LandingFooter />
    </div>
  );
}
