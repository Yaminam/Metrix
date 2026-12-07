import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Search, Users } from "lucide-react";
import { Pager, SortTh, Tabs, Th } from "@/features/staff/components/table-bits";
import { requireStaffPage } from "@/server/staff/staff";
import { allAdminRoles } from "@/server/staff/staff-accounts";
import { Avatar, EmptyState, PageHeader, Panel, PlanPill, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, trClass } from "@/features/staff/components/ui";

export const metadata = {
  title: "Users - Staff",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

function hrefWithPlan(base: string, current: Record<string, string | undefined>, plan: string | undefined) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, plan })) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}
const SORTS = ["email", "created_at", "last_sign_in_at"];

// Supabase's admin API has no server-side email filter or sort, so this reads
// up to 1000 users and filters/sorts/pages in memory - fine at this scale; a
// dedicated users index is the fix once the user table outgrows that.
export default async function StaffUsersPage(props: { searchParams: Promise<{ q?: string; sort?: string; dir?: string; page?: string; tab?: string; plan?: string }> }) {
  await requireStaffPage();
  const { q, sort: sortParam, dir: dirParam, page: pageParam, tab: tabParam, plan: planParam } = await props.searchParams;
  const tab = ["all", "admins", "free", "paying"].includes(tabParam ?? "") ? (tabParam as string) : "all";
  const planFilter = ["starter", "pro", "advanced"].includes(planParam ?? "") ? planParam : undefined;
  const sort = sortParam && SORTS.includes(sortParam) ? sortParam : "created_at";
  const dir: "asc" | "desc" = dirParam === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  // Control-panel account ids (staff_accounts) so SQL can tell admins from
  // customers: an app user counts as an admin when their email is a control-panel id.
  const adminRoles = await allAdminRoles();
  const admins = [...adminRoles.keys()];

  // Search, tabs, plan filter, sorting and paging all happen in Postgres.
  const [{ data: listRaw }, { data: countsRaw }] = await Promise.all([
    supabase.rpc("staff_list_users", { p_q: q?.trim() || null, p_tab: tab, p_plan: planFilter ?? null, p_admins: admins, p_sort: sort, p_dir: dir, p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE }),
    supabase.rpc("staff_user_counts", { p_admins: admins }),
  ]);
  type UserRow = { id: string; email: string | null; created_at: string; last_sign_in_at: string | null; confirmed: boolean; best_plan: string | null; is_admin: boolean; orgs: { name: string; role: string; plan: string }[]; total: number };
  const users = (listRaw ?? []) as UserRow[];
  const total = Number(users[0]?.total ?? 0);
  const c = (countsRaw ?? {}) as Record<string, number>;
  const counts = { all: c.all ?? 0, admins: c.admins ?? 0, free: c.free ?? 0, paying: c.paying ?? 0 };
  const planCounts: Record<string, number> = { starter: c.starter ?? 0, pro: c.pro ?? 0, advanced: c.advanced ?? 0 };

  const base = `${ADMIN_BASE}/users`;
  const params = { q, sort: sortParam, dir: dirParam, tab: tab === "all" ? undefined : tab, plan: planFilter };

  return (
    <div className="space-y-6">
      <PageHeader title="Users" description="Who a user is and which organisations they belong to." meta={<StatusPill tone="gray" dot={false}>{total} user{total === 1 ? "" : "s"}</StatusPill>} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          base={base}
          active={tab}
          params={{ q, sort: sortParam, dir: dirParam, plan: planFilter }}
          tabs={[
            { key: "all", label: `All (${counts.all})` },
            { key: "admins", label: `Admins (${counts.admins})` },
            { key: "free", label: `Free (${counts.free})` },
            { key: "paying", label: `Paying (${counts.paying})` },
          ]}
        />
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
          <span className="text-text-faint">Plan:</span>
          {(["starter", "pro", "advanced"] as const).map((p) => (
            <Link
              key={p}
              href={hrefWithPlan(base, { q, sort: sortParam, dir: dirParam, tab: tab === "all" ? undefined : tab }, planFilter === p ? undefined : p)}
              className={`rounded-full border px-2.5 py-1 capitalize ${planFilter === p ? "border-text bg-text text-paper" : "border-line text-text-muted hover:bg-canvas"}`}
            >
              {p} <span className="tabular-nums opacity-70">{planCounts[p]}</span>
            </Link>
          ))}
        </div>
      </div>

      <Panel flush>
        <form className="flex flex-wrap items-center gap-2.5 border-b border-line p-4" action={base}>
          <div className="relative min-w-[220px] max-w-md flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
            <input type="text" name="q" defaultValue={q} placeholder="Search by email or user ID" className="h-9 w-full rounded-lg border border-line bg-paper pr-3 pl-8 text-[13px] text-text placeholder:text-text-faint" />
          </div>
          {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
          {planFilter && <input type="hidden" name="plan" value={planFilter} />}
          <button type="submit" className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
            Search
          </button>
          {q && (
            <Link href={base} className="text-[13px] text-text-muted hover:text-text">
              Clear
            </Link>
          )}
        </form>

        <TableWrap>
          <table className={`${tableClass} min-w-[900px]`}>
            <thead className={theadClass}>
              <tr>
                <SortTh label="User" field="email" base={base} params={params} sort={sort} dir={dir} className="px-5 py-2.5" />
                <Th>Role</Th>
                <Th>Plan</Th>
                <Th>Status</Th>
                <Th>Organisations</Th>
                <SortTh label="Joined" field="created_at" base={base} params={params} sort={sort} dir={dir} />
                <SortTh label="Last sign-in" field="last_sign_in_at" base={base} params={params} sort={sort} dir={dir} />
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {users.map((u) => {
                const list = u.orgs ?? [];
                return (
                  <tr key={u.id} className={trClass}>
                    <td className="px-5 py-3 align-middle">
                      <Link href={`${base}/${u.id}`} className="flex items-center gap-3">
                        <Avatar name={u.email ?? u.id} size={32} />
                        <span className="min-w-0 truncate text-[13.5px] font-medium text-text hover:underline">{u.email}</span>
                      </Link>
                    </td>
                    <td className={tdClass}>
                      {(() => {
                        const role = u.email ? (adminRoles.get(u.email.trim().toLowerCase()) ?? null) : null;
                        return role ? <StatusPill tone="purple" dot={false}>Admin · {role.replace("_", " ")}</StatusPill> : <span className="text-[12.5px] text-text-muted">Customer</span>;
                      })()}
                    </td>
                    <td className={tdClass}>{u.best_plan ? <PlanPill plan={u.best_plan} /> : <span className="text-text-faint">-</span>}</td>
                    <td className={tdClass}>{u.confirmed ? <StatusPill tone="green">Confirmed</StatusPill> : <StatusPill tone="amber">Unconfirmed</StatusPill>}</td>
                    <td className={tdMutedClass}>
                      {list.length === 0 ? (
                        "-"
                      ) : (
                        <span className="flex flex-wrap items-center gap-1.5">
                          {list.slice(0, 2).map((o) => (
                            <span key={`${o.name}-${o.role}`} className="rounded-md bg-canvas px-1.5 py-0.5 text-[12px] text-text">
                              {o.name} <span className="text-text-faint capitalize">{o.role}</span>
                            </span>
                          ))}
                          {list.length > 2 && <span className="text-[12px] text-text-faint">+{list.length - 2} more</span>}
                        </span>
                      )}
                    </td>
                    <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{new Date(u.created_at).toLocaleDateString()}</td>
                    <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : "Never"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {users.length === 0 && <EmptyState icon={Users} title={q || tab !== "all" || planFilter ? "No users match these filters" : "No users yet"} />}
        </TableWrap>
      </Panel>
      <Pager base={base} params={params} page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} pageSize={PAGE_SIZE} />
    </div>
  );
}
