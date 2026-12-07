import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { Archive, Inbox, MailOpen, MessageSquare, Search } from "lucide-react";
import { createServiceClient } from "@/server/supabase/service";
import { Pager, Tabs } from "@/features/staff/components/table-bits";
import { EmptyState, KpiCard, PageHeader, Panel, StatusPill } from "@/features/staff/components/ui";
import { SubmissionRow } from "./submission-row";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Support Inbox - Staff",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;
const STATUSES = ["new", "read", "archived"] as const;
type Row = { id: string; name: string; email: string; company: string | null; message: string; status: "new" | "read" | "archived"; created_at: string; total: number };

// Search, status tabs and paging run in Postgres. New messages always sort first.
export default async function StaffSupportPage(props: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireStaffPage();
  const { q, status: statusParam, page: pageParam } = await props.searchParams;
  const status = STATUSES.find((s) => s === statusParam);
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  const [{ data }, ...countRes] = await Promise.all([
    supabase.rpc("staff_search_contacts", { p_q: q?.trim() || null, p_status: status ?? null, p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE }),
    ...STATUSES.map((s) => supabase.from("contact_submissions").select("id", { count: "exact", head: true }).eq("status", s)),
  ]);
  const [cNew, cRead, cArchived] = countRes.map((r) => r.count ?? 0);
  const rows = (data ?? []) as Row[];
  const total = Number(rows[0]?.total ?? 0);

  const base = `${ADMIN_BASE}/support`;
  const params = { q, status };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support Inbox"
        description={
          <>
            Messages from the public <code className="rounded bg-canvas px-1.5 py-0.5 text-[12px]">/contact</code> form. Staff get an email alert for each one, and the sender gets an acknowledgement. Reply from here or from your inbox.
          </>
        }
        meta={<StatusPill tone={cNew > 0 ? "amber" : "green"}>{cNew > 0 ? `${cNew} new` : "No new messages"}</StatusPill>}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="New" value={cNew} icon={Inbox} tone={cNew > 0 ? "warn" : "neutral"} hint="awaiting a reply" />
        <KpiCard label="Read" value={cRead} icon={MailOpen} />
        <KpiCard label="Archived" value={cArchived} icon={Archive} />
      </div>

      <Tabs
        base={base}
        active={status ?? "all"}
        params={{ q }}
        tabs={[{ key: "all", label: `All (${cNew + cRead + cArchived})` }, { key: "new", label: `New (${cNew})` }, { key: "read", label: `Read (${cRead})` }, { key: "archived", label: `Archived (${cArchived})` }]}
      />

      <Panel flush title="Messages" subtitle={`${total.toLocaleString()} ${q || status ? "match" : "total"}`}>
        <form className="flex flex-wrap items-center gap-2.5 border-b border-line p-4" action={base}>
          {status && <input type="hidden" name="status" value={status} />}
          <div className="relative min-w-[220px] max-w-md flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
            <input type="text" name="q" defaultValue={q} placeholder="Search name, email, company or message" className="h-9 w-full rounded-lg border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint" />
          </div>
          <button type="submit" className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">Search</button>
          {q && <Link href={status ? `${base}?status=${status}` : base} className="text-[13px] text-text-muted hover:text-text">Clear</Link>}
        </form>
        {rows.length > 0 ? (
          <div className="divide-y divide-line">
            {rows.map((s) => (
              <SubmissionRow key={s.id} submission={s} />
            ))}
          </div>
        ) : (
          <EmptyState icon={MessageSquare} title={q ? "No messages match this search" : status ? `No ${status} messages` : "No messages yet"} hint="New messages from the contact form will appear here." />
        )}
      </Panel>
      <Pager base={base} params={params} page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} pageSize={PAGE_SIZE} />
    </div>
  );
}
