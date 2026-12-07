import type { MetadataRoute } from "next";
import { getPublishedBlogPosts } from "@/lib/blog/service";
import { PRODUCT_PAGES, PLATFORM_PAGES } from "@/lib/marketing-content";
import { compareEntries } from "@/lib/compare-content";
import { SITE_URL } from "@/lib/site";
import { CONTENT_UPDATED_ISO } from "@/lib/seo";

// Rendered on every request, so a post published in the admin panel shows up in the
// sitemap immediately, with no rebuild or restart.
export const dynamic = "force-dynamic";

// Fixed dates: crawlers learn to ignore a lastmod that changes on every request.
// Bump these when the page content actually changes.
const CONTENT_UPDATED = new Date(`${CONTENT_UPDATED_ISO}T00:00:00Z`); // marketing pages
const LEGAL_UPDATED = new Date("2026-09-01T00:00:00Z"); // legal and trust documents

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {

  const staticPages = [
    { url: `${SITE_URL}/`, priority: 1, changeFrequency: "weekly" as const },
    { url: `${SITE_URL}/platform/try-now`, priority: 0.8, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/platform/get-a-free-brand-report`, priority: 0.8, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/blog`, priority: 0.8, changeFrequency: "weekly" as const },
    { url: `${SITE_URL}/pricing`, priority: 0.8, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/compare`, priority: 0.7, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/tools/ai-visibility-checker`, priority: 0.7, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/contact`, priority: 0.5, changeFrequency: "yearly" as const },
    { url: `${SITE_URL}/about`, priority: 0.4, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/privacy`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/security`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/legal`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/terms`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/refunds`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/delivery`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/dpa`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/dpdp`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/ai-transparency`, priority: 0.3, changeFrequency: "monthly" as const },
    { url: `${SITE_URL}/soc2-readiness`, priority: 0.3, changeFrequency: "monthly" as const },
  ].map((page) => ({
    ...page,
    lastModified: page.priority <= 0.3 ? LEGAL_UPDATED : CONTENT_UPDATED,
  }));

  const productPages = Object.keys(PRODUCT_PAGES).map((slug) => ({
    url: `${SITE_URL}/product/${slug}`,
    lastModified: CONTENT_UPDATED,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  const platformPages = Object.keys(PLATFORM_PAGES).map((slug) => ({
    url: `${SITE_URL}/platforms/${slug}`,
    lastModified: CONTENT_UPDATED,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  const comparePages = compareEntries().map((e) => ({
    url: `${SITE_URL}/compare/${e.slug}`,
    lastModified: CONTENT_UPDATED,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  const posts = await getPublishedBlogPosts();
  const blogPages = posts.map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}`,
    lastModified: new Date(`${post.updated}T00:00:00Z`),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [...staticPages, ...productPages, ...platformPages, ...comparePages, ...blogPages];
}
