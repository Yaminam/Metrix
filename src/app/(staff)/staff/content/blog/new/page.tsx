import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/features/staff/components/ui";
import { BlogPostForm } from "../blog-post-form";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "New Blog Post - Staff",
  robots: { index: false, follow: false },
};

export default async function NewBlogPostPage() {
  await requireStaffPage();
  return (
    <div className="max-w-3xl space-y-6">
      <Link href={`${ADMIN_BASE}/content/blog`} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted transition-colors hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        All posts
      </Link>
      <PageHeader title="New Post" description="Draft a new article. It stays unpublished until you publish it." />
      <BlogPostForm adminBase={ADMIN_BASE} />
    </div>
  );
}
