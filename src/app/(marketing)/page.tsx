import { jsonLdString } from "@/lib/jsonld";
import { createClient } from "@/server/supabase/server";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { HomeMotion } from "@/features/marketing/components/home/home-motion";
import { HomeHero } from "@/features/marketing/components/home/hero";
import { AnswerStory } from "@/features/marketing/components/home/answer-story";
import { PageWire } from "@/features/marketing/components/home/page-wire";
import {
  AgenciesSection,
  AgencyFaqSection,
  MeasuresSection,
  SetupSection,
  TrialActions,
  TrialSection,
} from "@/features/marketing/components/home/sections";
import { AGENCY_FAQ } from "@/features/marketing/components/home/content";
import "@/features/marketing/components/home/home.css";
import { getPlanRows } from "@/server/billing/plan-rows";
import { getSiteContentMany } from "@/server/site-content/service";
import { SITE_URL } from "@/config/site";
import {
  faqNode,
  graph,
  organizationNode,
  softwareApplicationNode,
  webPageNode,
  websiteNode,
} from "@/lib/seo";

// Editors can still override these from the control panel. Only a value someone actually saved
// replaces the page copy; the registry fallbacks describe the previous design.
const EDITABLE_KEYS = ["hero_subcopy", "hero_cta_label", "faq_heading", "final_cta_heading", "final_cta_body"] as const;

export default async function Home() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    planRows,
    siteContent,
  ] = await Promise.all([supabase.auth.getUser(), getPlanRows(), getSiteContentMany([...EDITABLE_KEYS])]);

  const isAuthenticated = Boolean(user);
  const saved = (key: (typeof EDITABLE_KEYS)[number]) => siteContent[key]?.trim() || undefined;

  // One graph for the whole site: the organisation, the site, the product and its real prices,
  // this page, and the FAQ shown further down the page.
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    softwareApplicationNode(planRows),
    webPageNode({
      url: `${SITE_URL}/`,
      name: "Metrix: AI visibility analytics. See how AI sees your brand.",
      description:
        "See when ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand, which competitors they recommend, and the sources behind every answer.",
      summary:
        "Metrix runs the questions your buyers ask through five AI assistants on their official APIs and reports how often each one names your brand, where you rank in the answer, how you are described, and which sources it cited.",
      primaryTopic: "AI search visibility",
    }),
    faqNode([...AGENCY_FAQ.items]),
  );

  return (
    <HomeMotion>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader isAuthenticated={isAuthenticated} />
      <main id="main">
        <HomeHero
          isAuthenticated={isAuthenticated}
          deck={saved("hero_subcopy")}
          ctaLabel={saved("hero_cta_label")}
          wire={<PageWire chapter="Hero" />}
        />
        <section id="how-it-works" className="mx-section" aria-label="How Metrix works" style={{ background: "#171a1f" }}>
          <PageWire chapter="Answer" />
          <AnswerStory />
        </section>
        <MeasuresSection wire={<PageWire chapter="Measures" />} />
        <SetupSection isAuthenticated={isAuthenticated} wire={<PageWire chapter="Setup" />} />
        <AgenciesSection wire={<PageWire chapter="Agency" />} />
        <AgencyFaqSection heading={saved("faq_heading")} wire={<PageWire chapter="FAQ" />} />
        <TrialSection heading={saved("final_cta_heading")} lead={saved("final_cta_body")} wire={<PageWire chapter="Trial" />} />
      </main>
      <LandingFooter
        isAuthenticated={isAuthenticated}
        lead={<TrialActions isAuthenticated={isAuthenticated} />}
        decoration={<PageWire chapter="Footer" />}
      />
    </HomeMotion>
  );
}
