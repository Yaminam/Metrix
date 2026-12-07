import { CampaignTracker } from "@/features/marketing/components/campaign-tracker";
import { jsonLdString } from "@/lib/jsonld";
import { createClient } from "@/server/supabase/server";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { ReportFaq } from "@/features/marketing/components/free-report/report-faq";
import { FREE_REPORT_FAQ } from "@/features/marketing/components/free-report/faq-data";
import {
  ReportEngineStrip,
} from "@/features/marketing/components/free-report/sections";
import { LogoMarquee } from "@/features/marketing/components/try-now/sections";
import { ReportVsTracking } from "@/features/marketing/components/free-report/report-compare";
import { ReportFinalCta } from "@/features/marketing/components/free-report/report-final-cta";
import { ReportStack } from "@/features/marketing/components/free-report/report-stack";
import { ReportHero } from "@/features/marketing/components/free-report/report-hero";
import { ReportOrbit } from "@/features/marketing/components/free-report/report-orbit";
import { SITE_URL } from "@/config/site";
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
    title: `${TITLE} | Metrix`,
    description: DESCRIPTION,
    siteName: "Metrix",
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
    webPageNode({ url: `${SITE_URL}${PATH}`, name: `${TITLE} | Metrix`, description: DESCRIPTION, primaryTopic: "AI search visibility" }),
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
