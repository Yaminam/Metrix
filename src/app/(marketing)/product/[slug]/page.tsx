import { jsonLdString } from "@/lib/jsonld";
import { notFound } from "next/navigation";
import { LandingHeader } from "@/features/marketing/components/landing-header";
import { LandingFooter } from "@/features/marketing/components/landing-footer";
import { MarketingPage } from "@/features/marketing/components/marketing-page";
import { PRODUCT_PAGES } from "@/content/marketing";
import { getPageSeo } from "@/content/marketing-seo";
import { SITE_URL } from "@/config/site";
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

  // The root layout appends "| Metrix", so the title stays bare here.
  return {
    title: content.eyebrow,
    description: metaDescription(content.subhead),
    keywords: seo?.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      title: `${content.eyebrow} | Metrix`,
      description: content.subhead,
      siteName: "Metrix",
      images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
      locale: "en_IN",
    },
    twitter: {
      card: "summary_large_image",
      title: `${content.eyebrow} | Metrix`,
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
      name: `${content.eyebrow} | Metrix`,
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
    <div className="mx-warm flex min-w-0 flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <MarketingPage content={content} seo={seo} />
      <LandingFooter />
    </div>
  );
}
