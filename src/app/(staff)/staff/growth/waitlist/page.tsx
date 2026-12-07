import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { Download, Globe, Hourglass, MapPin, Search, TrendingUp } from "lucide-react";
import { createServiceClient } from "@/server/supabase/service";
import { Pager } from "@/features/staff/components/table-bits";
import { AreaChart, Avatar, BarList, EmptyState, KpiCard, PageHeader, Panel, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = { title: "Waitlist - Staff", robots: { index: false, follow: false } };

const PAGE_SIZES = [25, 50, 100];
type Stats = { total: number; last7d: number; today: number; countries: { name: string; n: number }[]; daily: { day: string; n: number }[] };
type Row = { id: string; email: string; country: string | null; created_at: string; total: number };

// Search, country filter, date range and paging run in Postgres, so this stays fast at any size.
export default async function StaffWaitlistPage(props: { searchParams: Promise<{ q?: string; country?: string; from?: string; to?: string; size?: string; page?: string }> }) {
  await requireStaffPage();
  const { q, country, from, to, size, page: pageParam } = await props.searchParams;
  const pageSize = PAGE_SIZES.includes(Number(size)) ? Number(size) : 25;
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  const [{ data: statsRaw }, { data }] = await Promise.all([
    supabase.rpc("staff_waitlist_stats"),
    supabase.rpc("staff_search_waitlist", {
      p_q: q?.trim() || null,
      p_country: country || null,
      p_from: from ? new Date(`${from}T00:00:00Z`).toISOString() : null,
      p_to: to ? new Date(`${to}T23:59:59Z`).toISOString() : null,
      p_limit: pageSize,
      p_offset: (page - 1) * pageSize,
    }),
  ]);
  const stats = (statsRaw ?? { total: 0, last7d: 0, today: 0, countries: [], daily: [] }) as Stats;
  const rows = (data ?? []) as Row[];
  const total = Number(rows[0]?.total ?? 0);

  const base = `${ADMIN_BASE}/growth/waitlist`;
  const params = { q, country, from, to, size: pageSize === 25 ? undefined : String(pageSize) };
  const filtered = Boolean(q || country || from || to);
  const exportHref = `${base}/export?${new URLSearchParams({ ...(q ? { q } : {}), ...(country ? { country } : {}) }).toString()}`;
  const inputCls = "h-9 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text placeholder:text-text-faint";
  const top = stats.countries[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Waitlist"
        description="Visitors outside supported regions who asked to be told when Metrix opens for them."
        actions={
          <a href={exportHref} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-[13px] font-medium text-text hover:bg-canvas">
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total signups" value={stats.total.toLocaleString()} icon={Hourglass} spark={stats.daily.map((d) => Number(d.n))} />
        <KpiCard label="Last 7 days" value={stats.last7d} icon={TrendingUp} tone={stats.last7d > 0 ? "good" : "neutral"} hint={`${stats.today} today`} />
        <KpiCard label="Countries" value={stats.countries.length} icon={Globe} />
        <KpiCard label="Top country" value={<span className="text-[22px]">{top?.name ?? "-"}</span>} icon={MapPin} hint={top ? `${top.n} signups` : undefined} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Signups per day" subtitle="Last 30 days" className="xl:col-span-2">
          {stats.daily.length > 1 ? <AreaChart data={stats.daily.map((d) => ({ label: d.day, value: Number(d.n) }))} color="var(--color-engine-gemini)" height={150} ariaLabel="Waitlist signups per day over the last 30 days" /> : <EmptyState title="No data yet" icon={Hourglass} />}
        </Panel>
        <Panel title="By country" subtitle="All time, top 12">
          {stats.countries.length > 0 ? (
            <BarList rows={stats.countries.map((c) => ({ label: <Link href={`${base}?country=${encodeURIComponent(c.name)}`} className="hover:underline">{c.name}</Link>, value: Number(c.n) }))} color="var(--color-engine-gemini)" />
          ) : (
            <p className="text-[13px] text-text-muted">No data yet.</p>
          )}
        </Panel>
      </div>

      <Panel flush title="Signups" subtitle={`${total.toLocaleString()} ${filtered ? "match" : "total"}, newest first`}>
        <form className="flex flex-wrap items-center gap-2.5 border-b border-line p-4" action={base}>
          <div className="relative min-w-[200px] max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-text-faint" />
            <input type="text" name="q" defaultValue={q} placeholder="Search by email" className={`${inputCls} w-full pl-8`} />
          </div>
          <select name="country" defaultValue={country ?? ""} className={inputCls}>
            <option value="">All countries</option>
            {stats.countries.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
          <input type="date" name="from" defaultValue={from} aria-label="From date" className={inputCls} />
          <input type="date" name="to" defaultValue={to} aria-label="To date" className={inputCls} />
          <select name="size" defaultValue={String(pageSize)} className={inputCls} aria-label="Rows per page">
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} per page</option>)}
          </select>
          <button type="submit" className="h-9 rounded-lg bg-text px-3.5 text-[13px] font-medium text-paper hover:opacity-90">Apply</button>
          {filtered && <Link href={base} className="text-[13px] text-text-muted hover:text-text">Clear</Link>}
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={Hourglass} title={filtered ? "No signups match these filters" : "No signups yet"} hint="People from unsupported regions who join the waitlist appear here." />
        ) : (
          <TableWrap>
            <table className={`${tableClass} min-w-[460px]`}>
              <thead className={theadClass}>
                <tr><th className={thClass}>Email</th><th className={thClass}>Country</th><th className={thClass}>Joined</th></tr>
              </thead>
              <tbody className={tbodyClass}>
                {rows.map((r) => (
                  <tr key={r.id} className={trClass}>
                    <td className={tdClass}><span className="flex items-center gap-2.5"><Avatar name={r.email} size={24} />{r.email}</span></td>
                    <td className={tdMutedClass}>{r.country ?? "-"}</td>
                    <td className={`${tdMutedClass} tabular-nums`}>{new Date(r.created_at).toISOString().slice(0, 16).replace("T", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
      <Pager base={base} params={params} page={page} totalPages={Math.max(1, Math.ceil(total / pageSize))} total={total} pageSize={pageSize} />
    </div>
  );
}
