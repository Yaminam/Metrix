import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Building2, CreditCard, FolderTree, Hourglass, PauseCircle, Search, UserRound } from "lucide-react";
import { Pager, SortTh, Th } from "@/features/staff/components/table-bits";
import { Avatar, EmptyState, KpiCard, PageHeader, Panel, PlanPill, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass } from "@/features/staff/components/ui";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Organisations - Staff",
  robots: { index: false, follow: false },
};

const PLANS = ["trial", "starter", "pro", "advanced", "agency"];
const SORTS = ["plan", "created_at"];
const PAGE_SIZE = 20;

type Account = { id: string; owner_id: string | null; plan: string; trial_ends_at: string | null; billing_review: boolean; created_at: string };
type Workspace = { id: string; name: string; slug: string; suspended_at: string | null; created_at: string; billing_account_id: string };

/**
 * Customers and their workspaces, as a tree. The plan belongs to the billing account (one per person,
 * migration 0076); every workspace on it shares that plan, so the plan is shown once, on the customer.
 */
export default async function StaffOrganizationsPage(props: {
  searchParams: Promise<{ q?: string; plan?: string; status?: string; sort?: string; dir?: string; page?: string }>;
}) {
  await requireStaffPage();
  const { q, plan, status, sort: sortParam, dir: dirParam, page: pageParam } = await props.searchParams;
  const sort = sortParam && SORTS.includes(sortParam) ? sortParam : "created_at";
  const dir: "asc" | "desc" = dirParam === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  // ── Narrow the customers by search (workspace name/slug or the payer's email) and status ──
  let onlyAccounts: string[] | null = null;
  const term = q?.trim().replace(/[,()%]/g, " ");
  if (term) {
    const ids = new Set<string>();
    const { data: byWorkspace } = await supabase.from("orgs").select("billing_account_id").or(`name.ilike.%${term}%,slug.ilike.%${term}%`);
    for (const r of byWorkspace ?? []) if (r.billing_account_id) ids.add(r.billing_account_id as string);
    const needle = term.toLowerCase();
    const ownerIds: string[] = [];
    for (let p = 1; ; p++) {
      const { data } = await supabase.auth.admin.listUsers({ page: p, perPage: 1000 });
      ownerIds.push(...data.users.filter((u) => u.email?.toLowerCase().includes(needle)).map((u) => u.id));
      if (data.users.length < 1000) break;
    }
    if (ownerIds.length) {
      const { data: byOwner } = await supabase.from("billing_accounts").select("id").in("owner_id", ownerIds);
      for (const r of byOwner ?? []) ids.add(r.id as string);
    }
    onlyAccounts = [...ids];
  }
  if (status === "suspended") {
    const { data: suspended } = await supabase.from("orgs").select("billing_account_id").not("suspended_at", "is", null);
    const ids = new Set((suspended ?? []).map((r) => r.billing_account_id as string));
    onlyAccounts = onlyAccounts ? onlyAccounts.filter((id) => ids.has(id)) : [...ids];
  }
  if (status === "review") {
    const { data: flagged } = await supabase.from("billing_accounts").select("id").eq("billing_review", true);
    const ids = new Set((flagged ?? []).map((r) => r.id as string));
    onlyAccounts = onlyAccounts ? onlyAccounts.filter((id) => ids.has(id)) : [...ids];
  }

  let query = supabase
    .from("billing_accounts")
    .select("id, owner_id, plan, trial_ends_at, billing_review, created_at", { count: "exact" })
    .not("owner_id", "is", null)
    .order(sort, { ascending: dir === "asc" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (plan && PLANS.includes(plan)) query = query.eq("plan", plan);
  if (onlyAccounts) query = query.in("id", onlyAccounts.length ? onlyAccounts : ["00000000-0000-0000-0000-000000000000"]);
  const { data: accountRows, count } = await query;
  const accounts = (accountRows ?? []) as Account[];
  const accountIds = accounts.map((a) => a.id);

  const [{ count: workspaceCount }, { count: payingCount }, { count: trialCount }, { count: suspendedCount }] = await Promise.all([
    supabase.from("orgs").select("id", { count: "exact", head: true }),
    supabase.from("billing_accounts").select("id", { count: "exact", head: true }).neq("plan", "trial").not("owner_id", "is", null),
    supabase.from("billing_accounts").select("id", { count: "exact", head: true }).eq("plan", "trial").not("owner_id", "is", null),
    supabase.from("orgs").select("id", { count: "exact", head: true }).not("suspended_at", "is", null),
  ]);

  // ── Their workspaces and per-workspace numbers ──
  const { data: workspaceRows } = accountIds.length
    ? await supabase.from("orgs").select("id, name, slug, suspended_at, created_at, billing_account_id").in("billing_account_id", accountIds).order("created_at")
    : { data: [] as Workspace[] };
  const workspaces = (workspaceRows ?? []) as Workspace[];
  const orgIds = workspaces.map((w) => w.id);

  const today = new Date().toISOString().slice(0, 10);
  const [{ data: memberRows }, { data: projectRows }, { data: usageRows }] = await Promise.all([
    orgIds.length ? supabase.from("org_members").select("org_id").in("org_id", orgIds) : Promise.resolve({ data: [] as { org_id: string }[] }),
    orgIds.length ? supabase.from("projects").select("org_id").in("org_id", orgIds) : Promise.resolve({ data: [] as { org_id: string }[] }),
    orgIds.length
      ? supabase.from("usage_counters").select("org_id, checks_used").in("org_id", orgIds).lte("period_start", today).gte("period_end", today)
      : Promise.resolve({ data: [] as { org_id: string; checks_used: number }[] }),
  ]);
  const tally = (rows: { org_id: string }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.org_id, (m.get(r.org_id) ?? 0) + 1);
    return m;
  };
  const members = tally(memberRows);
  const brands = tally(projectRows);
  const checks = new Map<string, number>();
  for (const r of usageRows ?? []) checks.set(r.org_id, r.checks_used);

  const byAccount = new Map<string, Workspace[]>();
  for (const w of workspaces) byAccount.set(w.billing_account_id, [...(byAccount.get(w.billing_account_id) ?? []), w]);

  const owners = new Map<string, { email: string; name: string | null }>();
  await Promise.all(
    accounts.map(async (a) => {
      if (!a.owner_id) return;
      const { data } = await supabase.auth.admin.getUserById(a.owner_id);
      const meta = data.user?.user_metadata ?? {};
      if (data.user?.email) owners.set(a.id, { email: data.user.email, name: (meta.username ?? meta.full_name ?? meta.name ?? null) as string | null });
    }),
  );

  const total = count ?? 0;
  const params = { q, plan, status, sort: sortParam, dir: dirParam };
  const base = `${ADMIN_BASE}/organizations`;
  const inputClass = "h-9 rounded-lg border border-line bg-paper px-3 text-[13px] text-text placeholder:text-text-faint";
  const sum = (ws: Workspace[], m: Map<string, number>) => ws.reduce((n, w) => n + (m.get(w.id) ?? 0), 0);
  const trialEnded = (a: Account) => a.plan === "trial" && a.trial_ends_at !== null && a.trial_ends_at < new Date().toISOString();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organisations"
        description="Customers and the workspaces under them. A customer's plan covers every workspace they own."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Paying customers" value={payingCount ?? 0} icon={CreditCard} tone="good" hint="people on a paid plan" />
        <KpiCard label="Customers on trial" value={trialCount ?? 0} icon={Hourglass} tone="warn" />
        <KpiCard label="Workspaces" value={workspaceCount ?? 0} icon={Building2} hint="across all customers" />
        <KpiCard label="Suspended workspaces" value={suspendedCount ?? 0} icon={PauseCircle} tone={suspendedCount ? "bad" : "neutral"} />
      </div>

      <Panel flush>
        <form className="flex flex-wrap items-center gap-2.5 border-b border-line p-4" action={base}>
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
            <input type="text" name="q" defaultValue={q} placeholder="Search customer email or workspace" className={`${inputClass} w-full pl-8`} />
          </div>
          <select name="plan" defaultValue={plan ?? ""} className={`${inputClass} capitalize`}>
            <option value="">All plans</option>
            {PLANS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={status ?? ""} className={inputClass}>
            <option value="">All customers</option>
            <option value="review">Needs billing review</option>
            <option value="suspended">Has a suspended workspace</option>
          </select>
          <button type="submit" className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
            Apply
          </button>
          {(q || plan || status) && (
            <Link href={base} className="text-[13px] text-text-muted hover:text-text">
              Clear
            </Link>
          )}
        </form>

        <TableWrap>
          <table className={`${tableClass} min-w-[900px]`}>
            <thead className={theadClass}>
              <tr>
                <Th className="px-5 py-2.5">Customer / workspace</Th>
                <SortTh label="Plan" field="plan" base={base} params={params} sort={sort} dir={dir} />
                <Th>Status</Th>
                <Th>Members</Th>
                <Th>Brands</Th>
                <Th>Checks this period</Th>
                <SortTh label="Joined" field="created_at" base={base} params={params} sort={sort} dir={dir} />
              </tr>
            </thead>
            {accounts.map((account) => {
              const ws = byAccount.get(account.id) ?? [];
              const owner = owners.get(account.id);
              return (
                <tbody key={account.id} className={`${tbodyClass} border-t-4 border-canvas first:border-t-0`}>
                  <tr className="bg-canvas/40">
                    <td className="px-5 py-3 align-middle">
                      <Link href={`${ADMIN_BASE}/users/${account.owner_id}`} className="group flex items-center gap-3">
                        <Avatar name={owner?.email ?? "?"} size={34} />
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-semibold text-text group-hover:underline">{owner?.name || owner?.email || "Unknown user"}</span>
                          <span className="flex items-center gap-1.5 truncate text-[12px] text-text-faint">
                            {owner?.name && <span className="truncate">{owner.email} ·</span>}
                            <FolderTree className="h-3 w-3 shrink-0" />
                            {ws.length} workspace{ws.length === 1 ? "" : "s"}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className={tdClass}>
                      <PlanPill plan={account.plan} />
                    </td>
                    <td className={tdClass}>
                      {account.billing_review ? (
                        <StatusPill tone="amber">Needs review</StatusPill>
                      ) : account.plan !== "trial" ? (
                        <StatusPill tone="green">Paying</StatusPill>
                      ) : trialEnded(account) ? (
                        <StatusPill tone="gray">Trial ended</StatusPill>
                      ) : (
                        <StatusPill tone="amber">Trial</StatusPill>
                      )}
                    </td>
                    <td className={`${tdMutedClass} tabular-nums`}>{sum(ws, members)}</td>
                    <td className={`${tdMutedClass} tabular-nums`}>{sum(ws, brands)}</td>
                    <td className={`${tdMutedClass} tabular-nums`}>{sum(ws, checks)}</td>
                    <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{new Date(account.created_at).toLocaleDateString()}</td>
                  </tr>

                  {ws.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-2.5 pr-4 pl-[3.25rem] text-[12px] text-text-faint">
                        <span className="mr-2 font-mono text-line">└─</span>No workspaces
                      </td>
                    </tr>
                  ) : (
                    ws.map((w, i) => {
                      const last = i === ws.length - 1;
                      return (
                        <tr key={w.id} className="transition-colors hover:bg-canvas/50">
                          <td className="py-2.5 pr-4 pl-5 align-middle">
                            <Link href={`${base}/${w.id}`} className="group flex items-center gap-2">
                              {/* Tree line: a vertical rail down from the customer, with a branch into each workspace. */}
                              <span aria-hidden className="relative ml-[15px] h-9 w-5 shrink-0">
                                <span className={`absolute left-0 top-0 w-px bg-line ${last ? "h-1/2" : "h-full"}`} />
                                <span className="absolute left-0 top-1/2 h-px w-full bg-line" />
                              </span>
                              <Building2 className="h-3.5 w-3.5 shrink-0 text-text-faint" />
                              <span className="min-w-0">
                                <span className="block truncate text-[13px] text-text group-hover:underline">{w.name}</span>
                                <span className="block truncate text-[11.5px] text-text-faint">{w.slug}</span>
                              </span>
                            </Link>
                          </td>
                          <td className={`${tdMutedClass} text-[12px]`}>Shared</td>
                          <td className={tdClass}>{w.suspended_at ? <StatusPill tone="red">Suspended</StatusPill> : <span className="text-[12px] text-text-faint">Active</span>}</td>
                          <td className={`${tdClass} tabular-nums`}>{members.get(w.id) ?? 0}</td>
                          <td className={`${tdClass} tabular-nums`}>{brands.get(w.id) ?? 0}</td>
                          <td className={`${tdClass} tabular-nums`}>{checks.get(w.id) ?? 0}</td>
                          <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{new Date(w.created_at).toLocaleDateString()}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              );
            })}
          </table>
          {accounts.length === 0 && (
            <EmptyState
              icon={UserRound}
              title={q || plan || status ? "No customers match these filters" : "No customers yet"}
              hint={q || plan || status ? "Try clearing a filter or searching a different email or workspace." : undefined}
            />
          )}
        </TableWrap>
      </Panel>

      <Pager base={base} params={params} page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} pageSize={PAGE_SIZE} />
    </div>
  );
}
