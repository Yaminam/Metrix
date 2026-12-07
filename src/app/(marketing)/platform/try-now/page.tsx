import { CampaignTracker } from "@/features/marketing/components/campaign-tracker";
import { jsonLdString } from "@/lib/jsonld";
import { createClient } from "@/server/supabase/server";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { Pricing } from "@/features/marketing/components/pricing";
import { FaqExplorer } from "@/features/marketing/components/try-now/faq-explorer";
import { LANDING_FAQ } from "@/content/landing-faq";
import {
  CapabilityShowcase,
  IndustryGrid,
  LogoMarquee,
  PlatformGrid,
  RoleSections,
  StatQuote,
  Testimonials,
  TryNowFinalCta,
  TryNowHero,
} from "@/features/marketing/components/try-now/sections";
import { getPlanRows } from "@/server/billing/plan-rows";
import { PlanFinder } from "@/features/marketing/components/try-now/plan-finder";
import { MobileCtaBar, ScrollProgress, SmoothScroll, SpotlightTracker } from "@/features/marketing/components/try-now/interactions";
import type { Viewport } from "next";
import { SITE_URL } from "@/config/site";
import { breadcrumbNode, faqNode, graph, metaDescription, organizationNode, softwareApplicationNode, webPageNode, websiteNode } from "@/lib/seo";

const PATH = "/platform/try-now";
const TITLE = "Try Metrix";
const DESCRIPTION = metaDescription(
  "See how ChatGPT, Gemini, Claude, Perplexity and Grok talk about your brand, which competitors they recommend, and which sources they cite.",
);

// Same questions as the home page, so the copy and the FAQ JSON-LD never drift.
const FAQ_ITEMS = LANDING_FAQ;

// viewport-fit=cover lets the sticky mobile CTA sit above the home indicator (safe-area insets).
// Zoom stays enabled for accessibility.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}${PATH}` },
  openGraph: {
    type: "website",
    url: `${SITE_URL}${PATH}`,
    title: `${TITLE} | Metrix`,
    description: DESCRIPTION,
    siteName: "Metrix",
    locale: "en_IN",
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
};

export default async function TryNowPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    planRows,
  ] = await Promise.all([supabase.auth.getUser(), getPlanRows()]);
  const isAuthenticated = Boolean(user);

  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    softwareApplicationNode(planRows),
    webPageNode({ url: `${SITE_URL}${PATH}`, name: `${TITLE} | Metrix`, description: DESCRIPTION, primaryTopic: "AI search visibility" }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: TITLE, path: PATH },
    ]),
    faqNode(FAQ_ITEMS),
  );

  return (
    <div className="tn-page app-atmosphere flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <CampaignTracker page={PATH} />
      <SmoothScroll />
      <ScrollProgress />
      <SpotlightTracker />
      <LandingHeader isAuthenticated={isAuthenticated} />
      <TryNowHero isAuthenticated={isAuthenticated} />
      <LogoMarquee />
      <RoleSections />
      <PlatformGrid />
      <StatQuote />
      <CapabilityShowcase />
      <IndustryGrid />
      <Testimonials />
      <PlanFinder plans={planRows} />
      <Pricing plans={planRows} />
      <FaqExplorer items={FAQ_ITEMS} />
      <TryNowFinalCta isAuthenticated={isAuthenticated} />
      <LandingFooter isAuthenticated={isAuthenticated} />
      <MobileCtaBar isAuthenticated={isAuthenticated} />
    </div>
  );
}
