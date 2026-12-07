import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clientBrand } from "@/lib/client-portal";
import { loadBranding } from "@/lib/reports/branding";
import { getDashboardReportData } from "@/lib/reports/dashboard-report";
import { ReportShell } from "@/components/reports/report-shell";
import { DashboardReportView } from "@/components/reports/dashboard-report-view";
import { actionDelta, type MeasurementLike } from "@/lib/actions/rules";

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
        <section className="rounded-2xl border border-line bg-paper p-5">
          <p className="text-[13px] font-semibold tracking-wide text-text-muted uppercase">Monthly reports</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {(snapshots ?? []).map((s) => (
              <li key={s.id as string}>
                <Link href={`/client/${brand.projectId}/snapshots/${s.id}`} className="inline-flex rounded-lg border border-line px-3 py-1.5 text-sm text-text hover:bg-canvas">
                  {(s.data as { period?: { label?: string } })?.period?.label ?? (s.period_start as string)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(actions ?? []).length > 0 && (
        <section className="rounded-2xl border border-line bg-paper p-5">
          <p className="text-[13px] font-semibold tracking-wide text-text-muted uppercase">Work shipped and its measured effect</p>
          <ul className="mt-2 divide-y divide-line">
            {(actions ?? []).map((a) => {
              const d = actionDelta(((ms ?? []).filter((m) => m.action_id === a.id) as unknown) as MeasurementLike[]);
              return (
                <li key={a.id as string} className="flex flex-wrap justify-between gap-3 py-2 text-sm">
                  <span className="text-text">{a.title as string}</span>
                  <span className="text-text-muted">{d ? `${d.before}% → ${d.after}% after ${d.afterDays} days (${d.delta > 0 ? "+" : ""}${d.delta} pts)` : "Measuring"}</span>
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
