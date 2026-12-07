import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { EventOnView } from "@/components/analytics-event";
import { Pricing } from "@/components/landing/pricing";
import { getPlanRows } from "@/lib/plan-rows";
import { createClient } from "@/lib/supabase/server";
import { jsonLdString } from "@/lib/jsonld";
import { SITE_URL } from "@/lib/site";
import { breadcrumbNode, graph, metaDescription, organizationNode, softwareApplicationNode, webPageNode, websiteNode } from "@/lib/seo";

const DESCRIPTION = metaDescription(
  "MentionIndex pricing: Starter, Pro, Advanced and Agency plans with all five AI engines, prices in USD, monthly or annual, plus a free 7-day trial.",
);

export const metadata = {
  title: "Pricing",
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/pricing` },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/pricing`,
    title: "Pricing | MentionIndex",
    description: DESCRIPTION,
    locale: "en_IN",
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
};

export default async function PricingPage() {
  const supabase = await createClient();
  const [plans, { data }] = await Promise.all([getPlanRows(), supabase.auth.getUser()]);
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    softwareApplicationNode(plans),
    webPageNode({ url: `${SITE_URL}/pricing`, name: "MentionIndex pricing", description: DESCRIPTION }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Pricing", path: "/pricing" },
    ]),
  );
  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <EventOnView name="view_pricing" />
      <main className="flex-1 pt-20">
        <Pricing plans={plans} heading="Simple pricing, in USD" headingAs="h1" />
      </main>
      <LandingFooter isAuthenticated={Boolean(data.user)} />
    </div>
  );
}
