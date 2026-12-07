// Blog posts merged into another post. The old slug 301s to the kept one (see
// next.config.ts), is left out of the blog index, sitemap, feed and llms files,
// and is set to draft by the staff "sync from source" action. Kept dependency-free
// so next.config.ts can import it.
export const BLOG_REDIRECTS: Record<string, string> = {
  "ai-visibility-for-indian-brands": "ai-search-visibility-for-indian-brands",
  "ai-visibility-audit-checklist": "how-to-run-an-ai-visibility-audit",
};

export function isRedirectedBlogSlug(slug: string) {
  return Object.prototype.hasOwnProperty.call(BLOG_REDIRECTS, slug);
}
