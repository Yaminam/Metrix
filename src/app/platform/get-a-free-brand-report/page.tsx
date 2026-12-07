import { CampaignTracker } from "@/components/landing/campaign-tracker";
import { jsonLdString } from "@/lib/jsonld";
import { createClient } from "@/lib/supabase/server";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { ReportFaq } from "@/components/landing/free-report/report-faq";
import { FREE_REPORT_FAQ } from "@/components/landing/free-report/faq-data";
import {
  ReportEngineStrip,
} from "@/components/landing/free-report/sections";
import { LogoMarquee } from "@/components/landing/try-now/sections";
import { ReportVsTracking } from "@/components/landing/free-report/report-compare";
import { ReportFinalCta } from "@/components/landing/free-report/report-final-cta";
import { ReportStack } from "@/components/landing/free-report/report-stack";
import { ReportHero } from "@/components/landing/free-report/report-hero";
import { ReportOrbit } from "@/components/landing/free-report/report-orbit";
import { SITE_URL } from "@/lib/site";
import { breadcrumbNode, faqNode, graph, metaDescription, organizationNode, softwareApplicationNode, webPageNode, websiteNode } from "@/lib/seo";

const PATH = "/platform/get-a-free-brand-report";
const TITLE = "Get a free brand report";
const DESCRIPTION = metaDescription(
  "Get a free report on how ChatGPT, Gemini, Claude, Perplexity and Grok talk about your brand: where you are named, which competitors win, and which sources they cite.",
);

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}${PATH}` },
  openGraph: {
    type: "website",
    url: `${SITE_URL}${PATH}`,
    title: `${TITLE} | MentionIndex`,
    description: DESCRIPTION,
    siteName: "MentionIndex",
    locale: "en_IN",
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
};

export default async function FreeBrandReportPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAuthenticated = Boolean(user);

  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    softwareApplicationNode(),
    webPageNode({ url: `${SITE_URL}${PATH}`, name: `${TITLE} | MentionIndex`, description: DESCRIPTION, primaryTopic: "AI search visibility" }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: TITLE, path: PATH },
    ]),
    faqNode(FREE_REPORT_FAQ.map(({ q, a }) => ({ q, a }))),
  );

  return (
    <div className="app-atmosphere flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <CampaignTracker page={PATH} />
      <LandingHeader isAuthenticated={isAuthenticated} />
      <ReportHero isAuthenticated={isAuthenticated} />
      <ReportOrbit />
      <ReportEngineStrip />
      <ReportStack />
      <LogoMarquee />
      <ReportVsTracking />
      <ReportFaq />
      <ReportFinalCta isAuthenticated={isAuthenticated} />
      <LandingFooter isAuthenticated={isAuthenticated} />
    </div>
  );
}
