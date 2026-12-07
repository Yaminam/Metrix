import { jsonLdString } from "@/lib/jsonld";
import { notFound } from "next/navigation";
import { LandingHeader } from "@/components/landing/landing-header";
import { LandingFooter } from "@/components/landing/landing-footer";
import { CompareView } from "@/components/landing/compare-view";
import { getCompareEntry } from "@/lib/compare-content";
import { SITE_URL } from "@/lib/site";
import {
  breadcrumbNode,
  faqNode,
  graph,
  metaDescription,
  organizationNode,
  softwareApplicationNode,
  webPageNode,
  websiteNode,
} from "@/lib/seo";

export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const entry = getCompareEntry(slug);
  if (!entry) return {};
  const url = `${SITE_URL}/compare/${slug}`;
  return {
    title: entry.label,
    description: metaDescription(entry.description),
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      title: `${entry.label} | MentionIndex`,
      description: metaDescription(entry.description),
      siteName: "MentionIndex",
      locale: "en_IN",
      images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
    },
  };
}

export default async function ComparePage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const entry = getCompareEntry(slug);
  if (!entry) notFound();

  const url = `${SITE_URL}/compare/${slug}`;
  const jsonLd = graph(
    organizationNode(),
    websiteNode(),
    softwareApplicationNode(),
    webPageNode({ url, name: entry.title, description: entry.description, summary: entry.answer }),
    breadcrumbNode([
      { name: "Home", path: "/" },
      { name: "Compare", path: "/compare" },
      { name: entry.label, path: `/compare/${slug}` },
    ]),
    faqNode(entry.faq),
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-canvas">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <LandingHeader />
      <CompareView entry={entry} />
      <LandingFooter />
    </div>
  );
}
