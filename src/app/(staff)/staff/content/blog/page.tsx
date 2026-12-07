import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { FileText, Plus } from "lucide-react";
import { EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { SyncButton } from "./sync-button";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Blog Posts - Staff",
  robots: { index: false, follow: false },
};

export default async function StaffBlogListPage() {
  await requireStaffPage();
  const supabase = createServiceClient();
  const { data: posts } = await supabase
    .from("blog_posts")
    .select("id, slug, title, category, status, updated_at")
    .order("updated_at", { ascending: false });

  const all = posts ?? [];
  const published = all.filter((p) => p.status === "published").length;
  const categories = new Set(all.map((p) => p.category).filter(Boolean)).size;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Blog Posts"
        description="Database-backed. The public /blog reads only published posts."
        actions={
          <>
            <SyncButton />
            <Link href={`${ADMIN_BASE}/content/blog/new`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-text px-3.5 text-[13px] font-medium text-paper hover:opacity-90">
              <Plus className="h-3.5 w-3.5" />
              New post
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Total posts" value={all.length} icon={FileText} />
        <KpiCard label="Published" value={published} icon={FileText} tone="good" />
        <KpiCard label="Drafts" value={all.length - published} icon={FileText} tone={all.length - published ? "warn" : "neutral"} hint={`${categories} categories`} />
      </div>

      <Panel flush>
        <TableWrap>
          <table className={`${tableClass} min-w-[680px]`}>
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>Title</th>
                <th className={thClass}>Category</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Updated</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {all.map((p) => (
                <tr key={p.id} className={trClass}>
                  <td className={tdClass}>
                    <Link href={`${ADMIN_BASE}/content/blog/${p.id}`} className="font-medium text-text hover:underline">
                      {p.title}
                    </Link>
                    <p className="text-[12px] text-text-faint">/{p.slug}</p>
                  </td>
                  <td className={tdMutedClass}>{p.category}</td>
                  <td className={tdClass}>
                    <StatusPill tone={p.status === "published" ? "green" : "gray"}>{p.status}</StatusPill>
                  </td>
                  <td className={`${tdMutedClass} whitespace-nowrap`}>{new Date(p.updated_at).toLocaleString()}</td>
                  <td className={`${tdClass} text-right`}>
                    <Link href={`${ADMIN_BASE}/content/blog/${p.id}`} className="rounded-md border border-line px-2.5 py-1 text-[12.5px] text-text hover:bg-canvas">
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {all.length === 0 && <EmptyState title="No posts yet" hint="Sync from source or create a new one." icon={FileText} />}
        </TableWrap>
      </Panel>
    </div>
  );
}
