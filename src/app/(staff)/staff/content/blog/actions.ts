"use server";


import { ADMIN_BASE } from "@/server/staff/admin-path";
import { revalidatePath } from "next/cache";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { BLOG_POSTS } from "@/content/blog";
import { BLOG_REDIRECTS } from "@/content/blog-redirects";
import { pingIndexNow } from "@/server/integrations/indexnow";
import { SITE_URL } from "@/config/site";

type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

export type BlogPostInput = {
  slug: string;
  title: string;
  description: string;
  inShort: string;
  category: string;
  readingMinutes: number;
  keywords: string[];
  takeaways: string[];
  related: { label: string; href: string }[];
  faq: { q: string; a: string }[];
  sections: unknown; // validated below - the one field still authored as raw JSON
};

const VALID_CATEGORIES = ["Fundamentals", "Strategy", "Playbook", "Measurement"];

function validateSections(raw: unknown): { ok: true; sections: unknown[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) return { ok: false, error: "Sections must be a JSON array." };
  for (const s of raw) {
    if (!s || typeof s !== "object" || typeof (s as Record<string, unknown>).heading !== "string" || typeof (s as Record<string, unknown>).answer !== "string") {
      return { ok: false, error: "Every section needs at least a \"heading\" and an \"answer\" string." };
    }
  }
  return { ok: true, sections: raw };
}

function toPayload(input: BlogPostInput, actorEmail: string) {
  return {
    slug: input.slug.trim(),
    title: input.title.trim(),
    description: input.description.trim(),
    in_short: input.inShort.trim(),
    category: input.category,
    reading_minutes: input.readingMinutes,
    keywords: input.keywords,
    takeaways: input.takeaways,
    related: input.related,
    faq: input.faq,
    updated_by: actorEmail,
  };
}

export async function createBlogPost(input: BlogPostInput): Promise<ActionResult> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  if (!input.slug.trim() || !input.title.trim()) return { ok: false, error: "Slug and title are required." };
  if (!VALID_CATEGORIES.includes(input.category)) return { ok: false, error: "Not a real category." };
  const sections = validateSections(input.sections);
  if (!sections.ok) return { ok: false, error: sections.error };

  const service = createServiceClient();
  const { data, error } = await service
    .from("blog_posts")
    .insert({ ...toPayload(input, staffUser.email), sections: sections.sections, status: "draft" })
    .select("id")
    .single();

  if (error) return { ok: false, error: error.message.includes("duplicate") ? "That slug is already in use." : "Couldn't create the post." };

  await logAdminAction(staffUser.email, null, "blog_created", { slug: input.slug, title: input.title });
  revalidatePath(`${ADMIN_BASE}/content/blog`);
  return { ok: true, id: data.id };
}

export async function updateBlogPost(id: string, input: BlogPostInput): Promise<ActionResult> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };
  if (!input.slug.trim() || !input.title.trim()) return { ok: false, error: "Slug and title are required." };
  if (!VALID_CATEGORIES.includes(input.category)) return { ok: false, error: "Not a real category." };
  const sections = validateSections(input.sections);
  if (!sections.ok) return { ok: false, error: sections.error };

  const service = createServiceClient();
  const { data: existing } = await service.from("blog_posts").select("status").eq("id", id).maybeSingle();

  const { error } = await service
    .from("blog_posts")
    .update({ ...toPayload(input, staffUser.email), sections: sections.sections, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { ok: false, error: error.message.includes("duplicate") ? "That slug is already in use." : "Couldn't save the post." };

  await logAdminAction(staffUser.email, null, "blog_updated", { id, slug: input.slug });
  revalidatePath(`${ADMIN_BASE}/content/blog`);
  revalidatePath(`${ADMIN_BASE}/content/blog/${id}`);
  revalidatePath("/blog");
  revalidatePath(`/blog/${input.slug}`);
  // Already-live content changed - worth a re-crawl ping. A still-draft post
  // isn't public yet, so nothing to tell search engines about.
  if (existing?.status === "published") void pingIndexNow([`${SITE_URL}/blog/${input.slug}`]);
  return { ok: true };
}

export async function setBlogPostStatus(id: string, slug: string, status: "draft" | "published"): Promise<ActionResult> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const service = createServiceClient();
  const patch: Record<string, unknown> = { status };
  if (status === "published") patch.published_at = new Date().toISOString();

  const { error } = await service.from("blog_posts").update(patch).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update status." };

  await logAdminAction(staffUser.email, null, status === "published" ? "blog_published" : "blog_unpublished", { id, slug });
  revalidatePath(`${ADMIN_BASE}/content/blog`);
  revalidatePath(`${ADMIN_BASE}/content/blog/${id}`);
  revalidatePath("/blog");
  revalidatePath(`/blog/${slug}`);
  if (status === "published") void pingIndexNow([`${SITE_URL}/blog/${slug}`, `${SITE_URL}/blog`, `${SITE_URL}/sitemap.xml`]);
  return { ok: true };
}

export async function deleteBlogPost(id: string, slug: string): Promise<ActionResult> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const service = createServiceClient();
  const { error } = await service.from("blog_posts").delete().eq("id", id);
  if (error) return { ok: false, error: "Couldn't delete the post." };

  await logAdminAction(staffUser.email, null, "blog_deleted", { id, slug });
  revalidatePath(`${ADMIN_BASE}/content/blog`);
  revalidatePath("/blog");
  return { ok: true };
}

// One-time (but safe to re-run - upserts on slug) import of the hardcoded
// posts from src/content/blog.ts, so the DB-backed blog starts with the
// exact same content that was live before this migration, not empty.
export async function syncBlogPostsFromSource(): Promise<ActionResult> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const staffUser = { email: auth.email };

  const service = createServiceClient();
  const rows = BLOG_POSTS.map((post) => ({
    slug: post.slug,
    title: post.title,
    description: post.description,
    in_short: post.inShort,
    category: post.category,
    reading_minutes: post.readingMinutes,
    keywords: post.keywords,
    takeaways: post.takeaways,
    sections: post.sections,
    faq: post.faq,
    related: post.related,
    status: "published" as const,
    published_at: new Date(`${post.published}T00:00:00Z`).toISOString(),
    updated_by: staffUser.email,
  }));

  const { error } = await service.from("blog_posts").upsert(rows, { onConflict: "slug" });
  if (error) return { ok: false, error: "Sync failed." };

  // Posts merged into another one: unpublish the old rows (their URLs 301 to the kept post).
  const merged = Object.keys(BLOG_REDIRECTS);
  const { error: mergeError } = await service.from("blog_posts").update({ status: "draft", updated_by: staffUser.email }).in("slug", merged);
  if (mergeError) return { ok: false, error: "Sync failed." };

  await logAdminAction(staffUser.email, null, "blog_synced_from_source", { count: rows.length, unpublished_merged: merged });
  revalidatePath(`${ADMIN_BASE}/content/blog`);
  revalidatePath("/blog");
  void pingIndexNow([`${SITE_URL}/blog`, `${SITE_URL}/sitemap.xml`, ...rows.map((r) => `${SITE_URL}/blog/${r.slug}`)]);
  return { ok: true };
}
