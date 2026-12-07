import { ADMIN_BASE } from "@/server/staff/admin-path";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createServiceClient } from "@/server/supabase/service";
import { PageHeader } from "@/features/staff/components/ui";
import { BlogPostForm } from "../blog-post-form";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function EditBlogPostPage(props: { params: Promise<{ id: string }> }) {
  await requireStaffPage();
  const { id } = await props.params;
  const supabase = createServiceClient();

  const { data: post } = await supabase
    .from("blog_posts")
    .select("id, slug, title, description, in_short, category, reading_minutes, keywords, takeaways, related, faq, sections, status")
    .eq("id", id)
    .maybeSingle();

  if (!post) notFound();

  return (
    <div className="max-w-3xl space-y-6">
      <Link href={`${ADMIN_BASE}/content/blog`} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted transition-colors hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        All posts
      </Link>
      <PageHeader title={post.title} description={`/${post.slug}`} />
      <BlogPostForm existing={post} adminBase={ADMIN_BASE} />
    </div>
  );
}
