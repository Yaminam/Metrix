import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Activity, CircleAlert, DollarSign, Percent, Search } from "lucide-react";
import { ColumnChart, EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { Pager } from "@/features/staff/components/table-bits";
import { ENGINE_ORDER } from "@/config/engines";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Checks - Staff",
  robots: { index: false, follow: false },
};

const STATUSES = ["success", "error", "running", "pending"];
const PAGE_SIZES = [25, 50, 100];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = {
  id: string; run_at: string; engine_id: string; status: string; cost_usd: number | null; prompt_text: string; brand_name: string;
  project_id: string; org_id: string; org_name: string; total: number; total_errors: number; total_cost: number;
};

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

// Search, filtering, sorting, paging and totals all run in Postgres
// (staff_search_checks), so this page stays fast with hundreds of customers.
export default async function StaffChecksPage(props: {
  searchParams: Promise<{ q?: string; org?: string; engine?: string; status?: string; from?: string; to?: string; sort?: string; size?: string; page?: string }>;
}) {
  await requireStaffPage();
  const { q, org, engine, status, from, to, sort, size, page: pageParam } = await props.searchParams;
  const pageSize = PAGE_SIZES.includes(Number(size)) ? Number(size) : 25;
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  const orgId = org && UUID.test(org) ? org : null;
  const { data, error } = await supabase.rpc("staff_search_checks", {
    p_q: q?.trim() || null,
    p_org: orgId,
    p_engine: engine && ENGINE_ORDER.includes(engine as never) ? engine : null,
    p_status: status && STATUSES.includes(status) ? status : null,
    p_from: from ? new Date(from).toISOString() : null,
    p_to: to ? new Date(`${to}T23:59:59Z`).toISOString() : null,
    p_sort: sort === "cost" ? "cost" : "time",
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  const rows = (data ?? []) as Row[];
  const total = Number(rows[0]?.total ?? 0);
  const errors = Number(rows[0]?.total_errors ?? 0);
  const cost = Number(rows[0]?.total_cost ?? 0);
  const successRate = total ? Math.round(((total - errors) / total) * 100) : null;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const { data: dailyRaw } = await supabase.rpc("staff_daily_counts", { p_days: 30 });
  const daily = ((dailyRaw ?? []) as { day: string; checks: number }[]).map((d) => ({ label: d.day, value: Number(d.checks) }));

  const statusTone = (st: string) => (st === "error" ? "red" : st === "success" ? "green" : st === "running" ? "blue" : "gray");
  const engineColor: Record<string, string> = { chatgpt: "var(--color-engine-chatgpt)", gemini: "var(--color-engine-gemini)", claude: "var(--color-engine-claude)", perplexity: "var(--color-engine-perplexity)", grok: "var(--color-engine-grok)" };
  const inputClass = "h-9 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";
  const base = `${ADMIN_BASE}/product/checks`;
  const params = { q, org: orgId ?? undefined, engine, status, from, to, sort, size: pageSize === 25 ? undefined : String(pageSize) };
  const filtered = Boolean(q || orgId || engine || status || from || to);

  return (
    <div className="space-y-6">
      <PageHeader title="Checks" description="Every visibility check run across all customers. Search by organisation, brand or prompt." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={filtered ? "Matching checks" : "Total checks"} value={total.toLocaleString()} icon={Activity} />
        <KpiCard label="Success rate" value={successRate === null ? "-" : `${successRate}%`} icon={Percent} tone={successRate !== null && successRate < 90 ? "warn" : "good"} hint={filtered ? "in this view" : "all time"} />
        <KpiCard label="Failed" value={errors.toLocaleString()} icon={CircleAlert} tone={errors ? "bad" : "neutral"} />
        <KpiCard label="Total cost" value={`$${cost.toFixed(4)}`} icon={DollarSign} hint="provider spend" />
      </div>

      {daily.length > 1 && (
        <Panel title="Checks per day" subtitle="Last 30 days, all customers (ignores filters)">
          <ColumnChart data={daily} ariaLabel="Checks per day over the last 30 days" height={130} />
        </Panel>
      )}

      <Panel flush>
        <form className="flex flex-wrap items-center gap-2.5 border-b border-line p-4" action={base}>
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
            <input type="text" name="q" defaultValue={q} placeholder="Organisation, brand or prompt" className={`${inputClass} w-full pl-8`} />
          </div>
          {orgId && <input type="hidden" name="org" value={orgId} />}
          <select name="engine" defaultValue={engine ?? ""} className={`${inputClass} capitalize`}>
            <option value="">All engines</option>
            {ENGINE_ORDER.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
          <select name="status" defaultValue={status ?? ""} className={`${inputClass} capitalize`}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input type="date" name="from" defaultValue={from} aria-label="From date" className={inputClass} />
          <input type="date" name="to" defaultValue={to} aria-label="To date" className={inputClass} />
          <select name="sort" defaultValue={sort === "cost" ? "cost" : "time"} className={inputClass} aria-label="Sort">
            <option value="time">Newest first</option>
            <option value="cost">Highest cost</option>
          </select>
          <select name="size" defaultValue={String(pageSize)} className={inputClass} aria-label="Rows per page">
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} per page</option>)}
          </select>
          <button type="submit" className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">Apply</button>
          {filtered && <Link href={base} className="text-[13px] text-text-muted hover:text-text">Clear all</Link>}
        </form>

        {error && <p className="border-b border-line bg-red-wash px-5 py-3 text-[13px] text-red">Could not load checks. Please try again.</p>}

        <TableWrap>
          <table className={`${tableClass} min-w-[960px]`}>
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>Time</th>
                <th className={thClass}>Organisation</th>
                <th className={thClass}>Brand</th>
                <th className={thClass}>Prompt</th>
                <th className={thClass}>Engine</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Cost</th>
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {rows.map((c) => (
                <tr key={c.id} className={trClass}>
                  <td className={`${tdMutedClass} whitespace-nowrap`}>
                    <span className="block text-[13px] text-text tabular-nums">{new Date(c.run_at).toISOString().slice(0, 16).replace("T", " ")}</span>
                    <span className="text-[11.5px] text-text-faint">{ago(c.run_at)}</span>
                  </td>
                  <td className={tdClass}>
                    <Link href={`${ADMIN_BASE}/organizations/${c.org_id}`} className="font-medium text-text hover:underline">{c.org_name}</Link>
                  </td>
                  <td className={tdClass}>
                    <Link href={`${ADMIN_BASE}/product/projects/${c.project_id}`} className="hover:underline">{c.brand_name}</Link>
                  </td>
                  <td className={`${tdMutedClass} max-w-[320px]`}>
                    <span className="line-clamp-2 text-[12.5px] leading-snug" title={c.prompt_text}>{c.prompt_text}</span>
                  </td>
                  <td className={tdClass}>
                    <span className="flex items-center gap-2 capitalize">
                      <span className="h-2 w-2 rounded-full" style={{ background: engineColor[c.engine_id] ?? "var(--color-text-faint)" }} />
                      {c.engine_id}
                    </span>
                  </td>
                  <td className={tdClass}>
                    <Link href={`${ADMIN_BASE}/product/checks/${c.id}`} className="hover:opacity-80" title="Open check details">
                      <StatusPill tone={statusTone(c.status)}>{c.status}</StatusPill>
                    </Link>
                  </td>
                  <td className={`${tdMutedClass} text-right tabular-nums`}>{c.cost_usd ? `$${Number(c.cost_usd).toFixed(4)}` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState title="No checks match these filters" hint="Try a different search or widen the date range." icon={Activity} />}
        </TableWrap>
      </Panel>

      <Pager base={base} params={params} page={page} totalPages={totalPages} total={total} pageSize={pageSize} />
    </div>
  );
}
