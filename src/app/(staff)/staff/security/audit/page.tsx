import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Activity, Clock, ScrollText, Search, Users } from "lucide-react";
import { Pager, Tabs } from "@/features/staff/components/table-bits";
import { Avatar, BarList, EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Audit Log - Staff",
  robots: { index: false, follow: false },
};

// Category tabs group related actions so a busy log stays readable.
const CATEGORIES: { key: string; label: string; test: RegExp }[] = [
  { key: "customers", label: "Customers", test: /^(suspend_org|unsuspend_org|override_plan|customer_created|account_deleted_by_user)$/ },
  { key: "billing", label: "Billing", test: /^(subscription_|payment_|reminders_sent|credits_|spend_|runs_)/ },
  { key: "content", label: "Content", test: /^(blog_|site_content_|prompt_template_)/ },
  { key: "staff", label: "Staff access", test: /^staff_/ },
  { key: "system", label: "System", test: /^(revoke_report_share|support_status_changed|checks_reanalysed|sentry_test_sent|integration_tested|waitlist_exported)$/ },
];
const PAGE_SIZES = [25, 50, 100];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = { id: string; actor_email: string; action: string; org_id: string | null; org_name: string | null; detail: unknown; created_at: string; total: number };
type Stats = { total: number; last24h: number; last7d: number; admins7d: number; actions: string[]; topActors: { name: string; n: number }[] };

// Search, category, filters and paging all run in Postgres (staff_search_audit).
export default async function StaffAuditLogPage(props: {
  searchParams: Promise<{ q?: string; tab?: string; action?: string; actor?: string; org?: string; from?: string; to?: string; size?: string; page?: string }>;
}) {
  await requireStaffPage();
  const { q, tab: tabParam, action, actor, org, from, to, size, page: pageParam } = await props.searchParams;
  const tab = CATEGORIES.some((c) => c.key === tabParam) ? (tabParam as string) : "all";
  const pageSize = PAGE_SIZES.includes(Number(size)) ? Number(size) : 50;
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  const { data: statsRaw } = await supabase.rpc("staff_audit_stats");
  const stats = (statsRaw ?? { total: 0, last24h: 0, last7d: 0, admins7d: 0, actions: [], topActors: [] }) as Stats;

  // A category limits the actions searched; a specific action (if it belongs to the category) narrows further.
  const cat = CATEGORIES.find((c) => c.key === tab);
  let actions: string[] | null = cat ? stats.actions.filter((a) => cat.test.test(a)) : null;
  if (action && stats.actions.includes(action)) actions = actions ? actions.filter((a) => a === action) : [action];
  if (actions && actions.length === 0) actions = ["__none__"];

  const { data, error } = await supabase.rpc("staff_search_audit", {
    p_q: q?.trim() || null,
    p_actions: actions,
    p_actor: actor?.trim() || null,
    p_org: org && UUID.test(org) ? org : null,
    p_from: from ? new Date(`${from}T00:00:00Z`).toISOString() : null,
    p_to: to ? new Date(`${to}T23:59:59Z`).toISOString() : null,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  const rows = (data ?? []) as Row[];
  const total = Number(rows[0]?.total ?? 0);

  const base = `${ADMIN_BASE}/security/audit`;
  const params = { q, tab: tab === "all" ? undefined : tab, action, actor, org: org && UUID.test(org) ? org : undefined, from, to, size: pageSize === 50 ? undefined : String(pageSize) };
  const filtered = Boolean(q || action || actor || org || from || to || tab !== "all");
  const tone = (a: string) =>
    /delete|suspend_org|cancel|expired|revoke|paused|staff_removed/.test(a) ? "red" : /created|published|payment|restored|unsuspend|granted|resumed|invited|password_set/.test(a) ? "green" : /updated|override|reset|sent|reanalysed|enabled|disabled|tested/.test(a) ? "blue" : "gray";
  const inputCls = "h-9 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text placeholder:text-text-faint";

  return (
    <div className="space-y-6">
      <PageHeader title="Audit Log" description="Every sensitive staff action, platform-wide. Service-role only, never visible to customers." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Events, all time" value={stats.total.toLocaleString()} icon={ScrollText} />
        <KpiCard label="Last 24 hours" value={stats.last24h} icon={Clock} />
        <KpiCard label="Last 7 days" value={stats.last7d} icon={Activity} />
        <KpiCard label="Active admins (7d)" value={stats.admins7d} icon={Users} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Tabs
            base={base}
            active={tab}
            params={{ q, action, actor, org, from, to, size: params.size }}
            tabs={[{ key: "all", label: "All" }, ...CATEGORIES.map((c) => ({ key: c.key, label: c.label }))]}
          />
          <Panel flush>
            <form className="flex flex-wrap items-center gap-2.5 border-b border-line p-4" action={base}>
              {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
              {org && UUID.test(org) && <input type="hidden" name="org" value={org} />}
              <div className="relative min-w-[200px] max-w-sm flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
                <input type="text" name="q" defaultValue={q} placeholder="Search admin, action, organisation or details" className={`${inputCls} w-full pl-8`} />
              </div>
              <input type="text" name="actor" defaultValue={actor} placeholder="Admin email" className={`${inputCls} w-[170px]`} />
              <select name="action" defaultValue={action ?? ""} className={inputCls}>
                <option value="">All actions</option>
                {stats.actions.map((a) => (
                  <option key={a} value={a}>{a.replace(/_/g, " ")}</option>
                ))}
              </select>
              <input type="date" name="from" defaultValue={from} aria-label="From date" className={inputCls} />
              <input type="date" name="to" defaultValue={to} aria-label="To date" className={inputCls} />
              <select name="size" defaultValue={String(pageSize)} className={inputCls} aria-label="Rows per page">
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} per page</option>)}
              </select>
              <button type="submit" className="h-9 rounded-lg bg-text px-3.5 text-[13px] font-medium text-paper hover:opacity-90">Apply</button>
              {filtered && <Link href={base} className="text-[13px] text-text-muted hover:text-text">Clear</Link>}
            </form>
            {error && <p className="border-b border-line bg-red-wash px-5 py-3 text-[13px] text-red">Could not load the log. Please try again.</p>}

            {rows.length === 0 ? (
              <EmptyState icon={ScrollText} title={filtered ? "No admin actions match these filters" : "No admin actions recorded yet"} hint={filtered ? "Try widening the date range or clearing filters." : "Actions like suspending an organisation or recording a payment appear here."} />
            ) : (
              <TableWrap>
                <table className={`${tableClass} min-w-[760px]`}>
                  <thead className={theadClass}>
                    <tr>
                      <th className={thClass}>Time</th>
                      <th className={thClass}>Admin</th>
                      <th className={thClass}>Action</th>
                      <th className={thClass}>Organisation</th>
                      <th className={thClass}>Details</th>
                    </tr>
                  </thead>
                  <tbody className={tbodyClass}>
                    {rows.map((r) => (
                      <tr key={r.id} className={`${trClass} align-top`}>
                        <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap tabular-nums`}>{new Date(r.created_at).toISOString().slice(0, 16).replace("T", " ")}</td>
                        <td className={tdClass}>
                          <span className="flex items-center gap-2">
                            <Avatar name={r.actor_email} size={24} />
                            <span className="text-[13px]">{r.actor_email}</span>
                          </span>
                        </td>
                        <td className={tdClass}>
                          <StatusPill tone={tone(r.action)} dot={false}>{r.action.replace(/_/g, " ")}</StatusPill>
                        </td>
                        <td className={tdClass}>
                          {r.org_id ? <Link href={`${ADMIN_BASE}/organizations/${r.org_id}`} className="text-text hover:underline">{r.org_name ?? r.org_id}</Link> : <span className="text-text-faint">-</span>}
                        </td>
                        <td className={`${tdMutedClass} text-[12px]`}>
                          {r.detail ? (
                            <details>
                              <summary className="cursor-pointer text-text-muted hover:text-text">View</summary>
                              <pre className="mt-2 max-w-md overflow-auto rounded-lg bg-canvas p-3 text-[11.5px] whitespace-pre-wrap text-text">{JSON.stringify(r.detail, null, 2)}</pre>
                            </details>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Panel>
          <Pager base={base} params={params} page={page} totalPages={Math.max(1, Math.ceil(total / pageSize))} total={total} pageSize={pageSize} />
        </div>

        <Panel title="Most active admins" subtitle="Last 30 days">
          {stats.topActors.length === 0 ? <EmptyState title="No activity yet" icon={Users} /> : <BarList rows={stats.topActors.map((a) => ({ label: a.name, value: Number(a.n) }))} color="var(--color-engine-grok)" />}
        </Panel>
      </div>
      <p className="text-[12px] text-text-faint">Actions taken by the system itself (for example an automatic downgrade) appear with the actor &ldquo;system&rdquo;.</p>
    </div>
  );
}
