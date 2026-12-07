import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { clientBrand } from "@/server/workspace/client-portal";
import { loadBranding } from "@/lib/reports/branding";
import { getDashboardReportData } from "@/server/reports/dashboard-report";
import { ReportShell } from "@/features/reports/components/report-shell";
import { DashboardReportView } from "@/features/reports/components/dashboard-report-view";
import { actionDelta, type MeasurementLike } from "@/lib/action-items/rules";

export const metadata = { title: "AI visibility report", robots: { index: false, follow: false } };

function nowIso() {
  return new Date().toISOString();
}

// A client's read-only view of one brand. Access is checked on every request (lib/client-portal.ts); all
// reads use the service role and are scoped to this brand. Nothing here writes or spends credits.
export default async function ClientBrandPage(props: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await props.params;
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect(`/login?next=/client/${projectId}`);
  const db = createServiceClient();
  const brand = await clientBrand(db, user, projectId);
  if (!brand) notFound();

  const [data, { data: competitors }, { data: snapshots }, { data: actions }, branding] = await Promise.all([
    getDashboardReportData(db, brand.orgId, brand.projectId, brand.domain, 30, { generate: false }),
    db.from("competitors").select("name").eq("project_id", brand.projectId),
    db.from("report_snapshots").select("id, period_start, data").eq("project_id", brand.projectId).order("period_start", { ascending: false }).limit(12),
    db.from("actions").select("id, title, status, shipped_at").eq("project_id", brand.projectId).eq("status", "shipped").order("shipped_at", { ascending: false }).limit(20),
    loadBranding(db, brand.orgId),
  ]);
  const ids = (actions ?? []).map((a) => a.id as string);
  const { data: ms } = ids.length ? await db.from("action_measurements").select("action_id, kind, offset_days, status, result").in("action_id", ids) : { data: [] };

  return (
    <ReportShell
      branding={branding}
      orgId={brand.orgId}
      projectId={brand.projectId}
      brandName={brand.brandName}
      domain={brand.domain}
      reportSubtitle="AI visibility report"
      reportTitle="Whole-brand overview"
      windowDays={30}
      generatedAt={nowIso()}
      backHref="/client"
      backLabel="All reports"
    >
      {(snapshots ?? []).length > 0 && (
        <section className="break-inside-avoid">
          <p className="flex items-center gap-2.5 font-display text-[17px] font-bold tracking-[-0.02em] text-text before:size-2 before:shrink-0 before:bg-signal before:content-['']">Monthly reports</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {(snapshots ?? []).map((s) => (
              <li key={s.id as string}>
                <Link href={`/client/${brand.projectId}/snapshots/${s.id}`} className="inline-flex rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm font-medium text-text transition-colors hover:border-signal/40 hover:bg-signal-wash hover:text-signal-strong">
                  {(s.data as { period?: { label?: string } })?.period?.label ?? (s.period_start as string)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(actions ?? []).length > 0 && (
        <section className="break-inside-avoid">
          <p className="flex items-center gap-2.5 font-display text-[17px] font-bold tracking-[-0.02em] text-text before:size-2 before:shrink-0 before:bg-signal before:content-['']">Work shipped and its measured effect</p>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {(actions ?? []).map((a) => {
              const d = actionDelta(((ms ?? []).filter((m) => m.action_id === a.id) as unknown) as MeasurementLike[]);
              return (
                <li key={a.id as string} className="flex flex-wrap justify-between gap-3 py-2.5 text-sm">
                  <span className="text-text">{a.title as string}</span>
                  <span className="tabular-nums text-text-muted">{d ? `${d.before}% → ${d.after}% after ${d.afterDays} days (${d.delta > 0 ? "+" : ""}${d.delta} pts)` : "Measuring"}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <DashboardReportView data={data} brandNames={[brand.brandName]} competitorNames={(competitors ?? []).map((c) => c.name as string)} />
    </ReportShell>
  );
}
