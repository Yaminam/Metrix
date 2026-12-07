import { jsonLdString } from "@/lib/jsonld";
import { notFound } from "next/navigation";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { MarketingPage } from "@/components/landing/marketing-page";
import { PRODUCT_PAGES } from "@/lib/marketing-content";
import { getPageSeo } from "@/lib/marketing-seo";
import { SITE_URL } from "@/lib/site";
import {
  breadcrumbNode,
  faqNode,
  graph,
  organizationNode,
  softwareApplicationNode,
  webPageNode,
  websiteNode, metaDescription } from "@/lib/seo";

export function generateStaticParams() {
  return Object.keys(PRODUCT_PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const content = PRODUCT_PAGES[slug];
  if (!content) return {};
  const seo = getPageSeo(slug);
  const url = `${SITE_URL}/product/${slug}`;

  // The root layout appends "| MentionIndex", so the title stays bare here.
  return {
    title: content.eyebrow,
    description: metaDescription(content.subhead),
    keywords: seo?.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      title: `${content.eyebrow} | MentionIndex`,
      description: content.subhead,
      siteName: "MentionIndex",
      images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
      locale: "en_IN",
    },
    twitter: {
      card: "summary_large_image",
      title: `${content.eyebrow} | MentionIndex`,
      description: content.subhead,
    },
  };
}

export default async function ProductSlugPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const content = PRODUCT_PAGES[slug];
  if (!content) notFound();

  const seo = getPageSeo(slug);
  const url = `${SITE_URL}/product/${slug}`;

  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    softwareApplicationNode(),
    webPageNode({
      url,
      name: `${content.eyebrow} | MentionIndex`,
      description: content.subhead,
      summary: seo?.answer,
      primaryTopic: content.eyebrow,
      keywords: seo?.keywords,
    }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Product", path: "/#product" },
      { name: content.eyebrow, path: `/product/${slug}` },
    ]),
    faqNode(seo ? [{ q: seo.question, a: seo.answer }, ...content.faq] : content.faq),
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <MarketingPage content={content} seo={seo} />
      <LandingFooter />
    </div>
  );
}
