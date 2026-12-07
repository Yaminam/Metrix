import { createServiceClient } from "@/server/supabase/service";
import { Building2, CheckCheck, Eye, FolderKanban, MousePointerClick, UserPlus } from "lucide-react";
import { AreaChart, BarList, ColumnChart, EmptyState, KpiCard, PageHeader, Panel, StatusPill } from "@/features/staff/components/ui";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Analytics - Staff",
  robots: { index: false, follow: false },
};

const DAYS = 30;
const BAR_COLOR = "color-mix(in srgb, var(--color-text) 72%, transparent)";
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** Every day in the window, oldest first, as YYYY-MM-DD (UTC, like the SQL that groups by day). */
function lastDays(now: Date, days: number) {
  return Array.from({ length: days }, (_, i) => new Date(now.getTime() - (days - 1 - i) * 86400000).toISOString().slice(0, 10));
}

/** A value for every day, so days with nothing still take up their place on the chart. */
function fillDays(days: string[], rows: { day: string; n: number }[]) {
  const byDay = new Map(rows.map((r) => [r.day, Number(r.n)]));
  return days.map((day) => ({ label: day, value: byDay.get(day) ?? 0 }));
}

function countryName(code: string) {
  if (code === "Unknown") return code;
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function share(n: number, total: number) {
  return total > 0 ? `${Math.round((n / total) * 100)}%` : "";
}

export default async function StaffAnalyticsPage() {
  await requireStaffPage();
  const supabase = createServiceClient();
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysAgo = new Date(now.getTime() - DAYS * 24 * 60 * 60 * 1000).toISOString();
  const days = lastDays(now, DAYS);

  const gaConfigured = Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);

  const [{ data: userPage }, { count: orgs7d }, { count: orgs30d }, { count: projects7d }, { count: checks7d }, { count: shares7d }, { data: ctaRows }] =
    await Promise.all([
      supabase.auth.admin.listUsers({ perPage: 1000 }),
      supabase.from("orgs").select("id", { count: "exact", head: true }).gte("created_at", sevenDaysAgo),
      supabase.from("orgs").select("id", { count: "exact", head: true }).gte("created_at", thirtyDaysAgo),
      supabase.from("projects").select("id", { count: "exact", head: true }).gte("created_at", sevenDaysAgo),
      supabase.from("checks").select("id", { count: "exact", head: true }).gte("run_at", sevenDaysAgo),
      supabase.from("report_shares").select("id", { count: "exact", head: true }).gte("created_at", sevenDaysAgo),
      // CTA clicks per day for the card's trend line; the summary RPC only has a daily series for views.
      supabase.from("page_events").select("created_at").eq("event", "cta_click").gte("created_at", thirtyDaysAgo).limit(10000),
    ]);

  const { data: daily } = await supabase.rpc("staff_daily_counts", { p_days: DAYS });
  type Daily = { day: string; signups: number; orgs: number; checks: number };
  const series = (key: "signups" | "orgs" | "checks") => fillDays(days, ((daily ?? []) as Daily[]).map((d) => ({ day: d.day, n: Number(d[key]) })));

  type Row = { name?: string; path?: string; n: number };
  const { data: sumRaw } = await supabase.rpc("staff_page_event_summary", { p_days: DAYS });
  const site = (sumRaw ?? { views: 0, ctas: 0, daily: [], pages: [], referrers: [], countries: [], devices: [], cta_labels: [] }) as {
    views: number; ctas: number; daily: { day: string; n: number }[]; pages: Row[]; referrers: Row[]; countries: Row[]; devices: Row[]; cta_labels: Row[];
  };
  const views = Number(site.views);
  const ctas = Number(site.ctas);

  const ctaPerDay = new Map<string, number>();
  for (const r of (ctaRows ?? []) as { created_at: string }[]) {
    const day = r.created_at.slice(0, 10);
    ctaPerDay.set(day, (ctaPerDay.get(day) ?? 0) + 1);
  }
  const viewsSeries = fillDays(days, site.daily);
  const ctaSeries = days.map((day) => ({ label: day, value: ctaPerDay.get(day) ?? 0 }));
  const signupSeries = series("signups");

  const signups7d = (userPage?.users ?? []).filter((u) => u.created_at >= sevenDaysAgo).length;
  const signups30d = (userPage?.users ?? []).filter((u) => u.created_at >= thirtyDaysAgo).length;
  const ctaRate = views > 0 ? Math.round((ctas / views) * 1000) / 10 : 0;
  const peak = viewsSeries.reduce((best, d) => (d.value > best.value ? d : best), viewsSeries[0]);
  const avgPerDay = Math.round(views / DAYS);

  const lists: { title: string; subtitle: string; rows: { label: string; value: number; sub?: string }[]; className?: string }[] = [
    { title: "Top pages", subtitle: "Most viewed", rows: site.pages.map((r) => ({ label: r.path ?? "-", value: Number(r.n), sub: share(Number(r.n), views) })), className: "lg:col-span-2" },
    { title: "Referrers", subtitle: "Where visitors came from", rows: site.referrers.map((r) => ({ label: r.name ?? "-", value: Number(r.n), sub: share(Number(r.n), views) })) },
    { title: "Countries", subtitle: "By page views", rows: site.countries.map((r) => ({ label: countryName(r.name ?? "Unknown"), value: Number(r.n), sub: share(Number(r.n), views) })) },
    { title: "Devices", subtitle: "By page views", rows: site.devices.map((r) => ({ label: (r.name ?? "Unknown").replace(/^./, (c) => c.toUpperCase()), value: Number(r.n), sub: share(Number(r.n), views) })) },
    { title: "Buttons clicked", subtitle: "Calls to action", rows: site.cta_labels.map((r) => ({ label: r.name ?? "-", value: Number(r.n), sub: share(Number(r.n), ctas) })) },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Analytics"
        description="Site traffic from Metrix's own cookieless counter, and product activity from the database."
        meta={<StatusPill tone="gray" dot={false}>Last {DAYS} days</StatusPill>}
      />

      <section className="space-y-4">
        <div>
          <h2 className="text-[15px] font-semibold text-text">Site traffic</h2>
          <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-text-muted">
            Public pages only. No cookie, IP address or visitor ID is stored, so it counts every view regardless of cookie choice. Counts views, not unique
            people. Bots and Do Not Track visitors are excluded.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <KpiCard label="Page views" value={views.toLocaleString()} icon={Eye} hint={`${avgPerDay} a day`} spark={viewsSeries.map((d) => d.value)} />
          <KpiCard label="CTA clicks" value={ctas.toLocaleString()} icon={MousePointerClick} hint={`${ctaRate}% of views`} spark={ctaSeries.map((d) => d.value)} />
          <KpiCard label="Sign-ups" value={signups30d.toLocaleString()} icon={UserPlus} hint={`${signups7d} in the last 7 days`} spark={signupSeries.map((d) => d.value)} />
        </div>
        <Panel
          title="Page views per day"
          subtitle={views > 0 && peak ? `Busiest day: ${new Date(`${peak.label}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${peak.value} views` : `Last ${DAYS} days`}
        >
          {views > 0 ? <AreaChart data={viewsSeries} height={200} ariaLabel={`Page views per day over the last ${DAYS} days`} /> : <EmptyState title="No page views recorded yet" icon={Eye} />}
        </Panel>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {lists.map((l) => (
            <Panel key={l.title} title={l.title} subtitle={l.subtitle} className={l.className}>
              {l.rows.length === 0 ? <p className="text-[13px] text-text-muted">No data yet.</p> : <BarList rows={l.rows.slice(0, 8)} color={BAR_COLOR} />}
            </Panel>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-[15px] font-semibold text-text">
          Product activity <span className="font-normal text-text-muted">(from the database)</span>
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Sign-ups (7d)" value={signups7d} icon={UserPlus} spark={signupSeries.slice(-7).map((d) => d.value)} />
          <KpiCard label="Workspaces created (7d)" value={orgs7d ?? 0} icon={Building2} hint={`${orgs30d ?? 0} in 30 days`} />
          <KpiCard label="Brands created (7d)" value={projects7d ?? 0} icon={FolderKanban} />
          <KpiCard label="Checks run (7d)" value={(checks7d ?? 0).toLocaleString()} icon={CheckCheck} hint={`${shares7d ?? 0} reports shared`} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Sign-ups" subtitle={`Per day, last ${DAYS} days`}>
            <ColumnChart data={signupSeries} height={140} ariaLabel="Sign-ups per day" />
          </Panel>
          <Panel title="Workspaces created" subtitle={`Per day, last ${DAYS} days`}>
            <ColumnChart data={series("orgs")} height={140} color="var(--color-engine-gemini)" ariaLabel="Workspaces created per day" />
          </Panel>
          <Panel title="Checks run" subtitle={`Per day, last ${DAYS} days`}>
            <ColumnChart data={series("checks")} height={140} color="var(--color-chart-positive)" ariaLabel="Checks run per day" />
          </Panel>
        </div>
      </section>

      <Panel
        title="Google Analytics (GA4)"
        subtitle="Loads only for visitors who accept cookies"
        action={<StatusPill tone={gaConfigured ? "green" : "gray"}>{gaConfigured ? "Connected" : "Not connected"}</StatusPill>}
      >
        {gaConfigured ? (
          <p className="text-[13.5px] text-text-muted">
            The GA4 script is loaded. Funnels and conversions live in Google Analytics itself; this page doesn&apos;t pull that data in.
          </p>
        ) : (
          <p className="text-[13.5px] text-text-muted">
            Add <code className="rounded bg-canvas px-1.5 py-0.5 text-[12px]">NEXT_PUBLIC_GA_MEASUREMENT_ID</code> to turn it on. The site traffic above works
            without it.
          </p>
        )}
      </Panel>
    </div>
  );
}
