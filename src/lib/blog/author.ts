import { SITE_NAME, SITE_URL } from "@/config/site";

export type BlogAuthor = {
  name: string;
  /** Job title, shown next to a named person. */
  title?: string;
  url?: string;
  /** True when a named person is configured; false means the site's editorial team. */
  isPerson: boolean;
};

function env(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

/** Byline author. Configured through env so no person is named unless the team sets one. */
export function blogAuthor(): BlogAuthor {
  const name = env("BLOG_AUTHOR_NAME");
  if (!name) return { name: `${SITE_NAME} editorial team`, url: SITE_URL, isPerson: false };
  return { name, title: env("BLOG_AUTHOR_TITLE"), url: env("BLOG_AUTHOR_URL"), isPerson: true };
}

export function blogReviewer(): string | undefined {
  return env("BLOG_REVIEWER_NAME");
}

/** schema.org `author` for BlogPosting. */
export function authorJsonLd(a: BlogAuthor = blogAuthor()) {
  return {
    "@type": a.isPerson ? "Person" : "Organization",
    name: a.name,
    ...(a.url ? { url: a.url } : {}),
    ...(a.isPerson && a.title ? { jobTitle: a.title } : {}),
  };
}

/** schema.org `reviewedBy` for BlogPosting, or an empty object when no reviewer is configured. */
export function reviewerJsonLd(reviewer: string | undefined = blogReviewer()) {
  return reviewer ? { reviewedBy: { "@type": "Person", name: reviewer } } : {};
}
