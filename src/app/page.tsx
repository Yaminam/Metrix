import { jsonLdString } from "@/lib/jsonld";
import { createClient } from "@/lib/supabase/server";
import { LandingHeader } from "@/components/landing/landing-header";
import { Splash } from "@/components/landing/splash";
import { PauseOffscreen, SmoothScroll } from "@/components/landing/try-now/interactions";
import { Hero } from "@/components/landing/hero";
import { PromptTicker } from "@/components/landing/prompt-ticker";
import { EngineStrip } from "@/components/landing/engine-strip";
import { ValueShift } from "@/components/landing/value-shift";
import { ProductTour } from "@/components/landing/product-tour";
import { MetricTiles } from "@/components/landing/metric-tiles";
import { HowItWorks } from "@/components/landing/how-it-works";
import { ProofBand } from "@/components/landing/proof-band";
import { LogoMarquee } from "@/components/landing/try-now/sections";
import { FeatureGrid } from "@/components/landing/feature-grid";
import { EngineIntelligence } from "@/components/landing/engine-intelligence";
import { ForAgencies } from "@/components/landing/for-agencies";
import { WhyUs } from "@/components/landing/why-us";
import { Pricing } from "@/components/landing/pricing";
import { getPlanRows } from "@/lib/plan-rows";
import { Faq } from "@/components/landing/faq";
import { HomeCta } from "@/components/landing/home-cta";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LANDING_FAQ } from "@/lib/landing-faq";
import { getSiteContentMany } from "@/lib/site-content/service";
import { SITE_CONTENT_FIELDS } from "@/lib/site-content/registry";
import { SITE_URL } from "@/lib/site";
import {
  faqNode,
  graph,
  organizationNode,
  softwareApplicationNode,
  webPageNode,
  websiteNode,
} from "@/lib/seo";

export default async function Home() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    planRows,
    siteContent,
  ] = await Promise.all([
    supabase.auth.getUser(),
    getPlanRows(),
    getSiteContentMany(SITE_CONTENT_FIELDS.map((f) => f.key)),
  ]);

  const isAuthenticated = Boolean(user);

  const fallbackByKey = new Map(SITE_CONTENT_FIELDS.map((f) => [f.key, f.fallback]));
  const heroSubcopy = siteContent.hero_subcopy ?? fallbackByKey.get("hero_subcopy")!;
  const heroCtaLabel = siteContent.hero_cta_label ?? fallbackByKey.get("hero_cta_label")!;
  const pricingHeading = siteContent.pricing_heading ?? fallbackByKey.get("pricing_heading")!;
  const copy = (key: string) => siteContent[key] ?? fallbackByKey.get(key)!;
  let faqItems = LANDING_FAQ;
  try {
    if (siteContent.faq_json) faqItems = JSON.parse(siteContent.faq_json);
  } catch {
    faqItems = LANDING_FAQ;
  }

  // One graph for the whole site: the organisation, the site, the product and
  // its real prices, this page, and the FAQ shown further down the page.
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    softwareApplicationNode(planRows),
    webPageNode({
      url: `${SITE_URL}/`,
      name: "MentionIndex: AI search visibility for brands",
      description:
        "Track how often ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand, with position, sentiment and the sources behind every answer.",
      summary:
        "MentionIndex runs your prompts through five AI assistants on their official APIs and reports how often each one names your brand, where you rank in the answer, how you are described, and which sources it cited.",
      primaryTopic: "AI search visibility",
    }),
    faqNode(faqItems),
  );

  return (
    <div className="app-atmosphere flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <Splash />
      <SmoothScroll />
      <LandingHeader isAuthenticated={isAuthenticated} />
      <Hero isAuthenticated={isAuthenticated} subcopy={heroSubcopy} ctaLabel={heroCtaLabel} />
      <PauseOffscreen>
        <PromptTicker />
      </PauseOffscreen>
      <EngineStrip />
      <ValueShift description={copy("value_shift_description")} />
      <ProductTour />
      <MetricTiles heading={copy("metric_tiles_heading")} />
      <HowItWorks />
      <ProofBand />
      <LogoMarquee />
      <FeatureGrid />
      <EngineIntelligence />
      <ForAgencies />
      <WhyUs />
      <Pricing plans={planRows} heading={pricingHeading} />
      <Faq items={faqItems} heading={copy("faq_heading")} />
      <HomeCta isAuthenticated={isAuthenticated} heading={copy("final_cta_heading")} body={copy("final_cta_body")} />
      <LandingFooter isAuthenticated={isAuthenticated} />
    </div>
  );
}
