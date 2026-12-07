import { jsonLdString } from "@/lib/jsonld";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { Container, Section } from "@/features/marketing/components/landing-ui";
import { SITE_NAME, SITE_URL } from "@/config/site";
import { breadcrumbNode, faqNode, graph, metaDescription, ORG_ID, organizationNode, websiteNode } from "@/lib/seo";
import { Checker } from "./checker";

const URL_PATH = "/tools/ai-visibility-checker";
const TITLE = "Free AI visibility checker";
const DESCRIPTION = metaDescription(
  "Free AI visibility checker: see whether ChatGPT, Gemini, Claude and Perplexity can find and quote your site. Tests crawler access, llms.txt and schema.",
);

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}${URL_PATH}` },
  openGraph: {
    type: "website",
    url: `${SITE_URL}${URL_PATH}`,
    title: `${TITLE} | ${SITE_NAME}`,
    description: DESCRIPTION,
    locale: "en_IN",
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
};

const FAQ = [
  {
    q: "What does the AI visibility checker test?",
    a: "It fetches your homepage, robots.txt, llms.txt and sitemap and checks what an AI crawler would see: whether ChatGPT, Perplexity, Claude and Google's AI crawlers are allowed, whether the page can be indexed, and whether it has a clear title, description, canonical URL, H1 and JSON-LD structured data.",
  },
  {
    q: "Does a high score mean AI assistants will recommend my brand?",
    a: "No. The score measures technical readiness only: whether assistants can reach and read your site. Whether they actually name your brand depends on the answers they generate, which is what Metrix measures across ChatGPT, Gemini, Claude, Perplexity and Grok.",
  },
  {
    q: "Should I block GPTBot or ClaudeBot?",
    a: "Blocking training crawlers such as GPTBot and ClaudeBot is a choice about model training. Blocking search and browsing agents such as OAI-SearchBot, ChatGPT-User, PerplexityBot and Claude-SearchBot stops assistants from fetching your pages to answer questions, which usually lowers your visibility.",
  },
  {
    q: "What is llms.txt?",
    a: "llms.txt is a plain-text file at the root of a site that summarises what the site is and links to its most useful pages, written for AI assistants. It is a proposed convention, not a guarantee of citations, but it is cheap to publish and easy for an assistant to read.",
  },
  {
    q: "Do you store the domain I enter?",
    a: "No. The check runs when you submit the form and the result is shown to you. We do not save the domain or the report.",
  },
];

export default function ReadinessCheckerPage() {
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}${URL_PATH}#app`,
      name: TITLE,
      url: `${SITE_URL}${URL_PATH}`,
      description: DESCRIPTION,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@id": ORG_ID },
      inLanguage: "en",
    },
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: TITLE, path: URL_PATH },
    ]),
    faqNode(FAQ),
  );

  return (
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <Section full={false} className="pt-28">
        <Container className="max-w-3xl">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Free tool</p>
          <h1 className="mt-3 text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-text sm:text-[40px]">
            Free AI visibility checker: can AI assistants find and quote your website?
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-text-muted">
            This free AI visibility checker tests the technical side of AI visibility in about five seconds: whether ChatGPT, Perplexity, Claude and Gemini&apos;s crawlers are allowed in, and whether your pages are indexable, described and marked up so an assistant can read them. It checks whether assistants can reach and read your site, not whether they name your brand today. No signup.
          </p>
          <Checker />

          <div className="mt-14 space-y-5">
            <h2 className="text-[20px] font-semibold tracking-tight text-text">Questions</h2>
            {FAQ.map((item) => (
              <div key={item.q} className="surface-panel p-5">
                <h3 className="text-[14.5px] font-semibold text-text">{item.q}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-text-muted">{item.a}</p>
              </div>
            ))}
          </div>
        </Container>
      </Section>
      <LandingFooter />
    </div>
  );
}
