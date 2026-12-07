import { createClient } from "@/server/supabase/server";
import type { BlogPost } from "@/content/blog";
import { isRedirectedBlogSlug } from "@/content/blog-redirects";

export type BlogPostRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  in_short: string;
  category: string;
  reading_minutes: number;
  keywords: string[];
  takeaways: string[];
  sections: BlogPost["sections"];
  faq: BlogPost["faq"];
  related: BlogPost["related"];
  status: "draft" | "published";
  published_at: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

const COLUMNS =
  "id, slug, title, description, in_short, category, reading_minutes, keywords, takeaways, sections, faq, related, status, published_at, updated_by, created_at, updated_at";

// Maps the DB row back onto the exact BlogPost shape the presentation
// components already expect, so the public pages needed a data-source swap,
// not a rewrite.
export function rowToBlogPost(row: BlogPostRow): BlogPost {
  return {
    slug: row.slug,
    title: row.title,
    description: row.description,
    inShort: row.in_short,
    category: row.category as BlogPost["category"],
    published: (row.published_at ?? row.created_at).slice(0, 10),
    updated: row.updated_at.slice(0, 10),
    readingMinutes: row.reading_minutes,
    keywords: row.keywords ?? [],
    takeaways: row.takeaways ?? [],
    sections: row.sections ?? [],
    faq: row.faq ?? [],
    related: row.related ?? [],
  };
}

// Public reads use the anon-key client - RLS's `status = 'published'` policy
// is the actual access control here, not application code filtering it out.
export async function getPublishedBlogPosts(): Promise<BlogPost[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("blog_posts").select(COLUMNS).eq("status", "published").order("published_at", { ascending: false });
  // A merged post's old row may still be published until staff re-sync; keep it out of every listing.
  return (data ?? []).filter((row) => !isRedirectedBlogSlug((row as BlogPostRow).slug)).map((row) => rowToBlogPost(row as BlogPostRow));
}

export async function getPublishedBlogPost(slug: string): Promise<BlogPost | null> {
  if (isRedirectedBlogSlug(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("blog_posts").select(COLUMNS).eq("status", "published").eq("slug", slug).maybeSingle();
  return data ? rowToBlogPost(data as BlogPostRow) : null;
}
