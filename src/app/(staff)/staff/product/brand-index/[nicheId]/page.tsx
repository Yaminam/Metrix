import { notFound } from "next/navigation";
import { CircleDollarSign, ListChecks, MessageSquare, Users } from "lucide-react";
import { KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { Breadcrumbs, Tabs } from "@/features/staff/components/table-bits";
import { requireStaffPage } from "@/server/staff/staff";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { createServiceClient } from "@/server/supabase/service";
import { loadNicheCustomers, loadStaffNiche } from "@/server/brand-index/data";
import { NicheCustomers } from "../link-editors";
import { ANSWERS_PER_MONTH, COST_PER_NICHE_MONTH, INDEX_AIS, NICHE_STATUS, QUESTIONS_PER_NICHE, STEADY_BELOW_POINTS } from "@/lib/brand-index/model";
import { BrandListEditor, QuestionsEditor, ReviewPanel } from "./niche-editor";

export const metadata = {
  title: "Brand Index niche - Staff",
  robots: { index: false, follow: false },
};

const TABS = [
  { key: "results", label: "Results" },
  { key: "questions", label: "Questions" },
  { key: "brands", label: "Brand list" },
  { key: "customers", label: "Customers" },
  { key: "runs", label: "Runs" },
];

const RUN_STATUS: Record<string, { label: string; tone: "gray" | "blue" | "purple" | "green" | "red" }> = {
  scheduled: { label: "Scheduled", tone: "blue" },
  running: { label: "Running", tone: "purple" },
  done: { label: "Done", tone: "green" },
  failed: { label: "Failed", tone: "red" },
};

export default async function StaffNichePage(props: { params: Promise<{ nicheId: string }>; searchParams: Promise<{ tab?: string }> }) {
  await requireStaffPage();
  const { nicheId } = await props.params;
  const { tab: tabParam } = await props.searchParams;
  const db = createServiceClient();
  const niche = await loadStaffNiche(db, nicheId);
  if (!niche) notFound();
  const base = `${ADMIN_BASE}/product/brand-index`;
  const tab = TABS.some((t) => t.key === tabParam) ? (tabParam as string) : niche.status === "needs_questions" ? "questions" : "results";
  const status = NICHE_STATUS[niche.status as keyof typeof NICHE_STATUS] ?? { label: niche.status, tone: "gray" as const };
  const month = niche.month;

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs trail={[{ label: "Brand Index", href: base }, { label: `${niche.name} · ${niche.market}` }]} />
        <PageHeader title={`${niche.name} · ${niche.market}`} description={`${niche.sector} › ${niche.industry}`} meta={<StatusPill tone={status.tone}>{status.label}</StatusPill>} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Brands ranked" value={month?.rows.length || "–"} icon={Users} hint={month ? month.label : "after the first run"} />
        <KpiCard label="Questions" value={`${niche.questions.length}/${QUESTIONS_PER_NICHE}`} icon={MessageSquare} hint={niche.questionVersion ? `version ${niche.questionVersion}` : "none approved yet"} />
        <KpiCard label="Answers a month" value={ANSWERS_PER_MONTH} icon={ListChecks} hint={`${QUESTIONS_PER_NICHE} questions × ${INDEX_AIS.length} AIs × 2 runs`} />
        <KpiCard label="AI cost" value={`$${COST_PER_NICHE_MONTH}`} icon={CircleDollarSign} hint="a month for this niche (estimate)" />
      </div>

      <Tabs tabs={TABS} active={tab} base={`${base}/${niche.id}`} />

      {tab === "results" &&
        (!month ? (
          <Panel title="No results yet">
            <p className="text-[13px] text-text-muted">
              {niche.questionVersion ? "Questions are approved. Results show here for review after the first run." : "Approve the questions to start the first run."} Nothing
              is shown to customers before you publish.
            </p>
          </Panel>
        ) : (
          <div className="space-y-4">
            <Panel
              flush
              title={`${month.label} ranking`}
              subtitle={`Share of ${month.answers} answers that name each brand${month.status === "published" ? " · published" : " · in review, not visible to customers"}`}
            >
              <TableWrap>
                <table className={`${tableClass} min-w-[720px]`}>
                  <thead className={theadClass}>
                    <tr>
                      <th className={thClass}>#</th>
                      <th className={thClass}>Brand</th>
                      <th className={`${thClass} text-right`}>Score</th>
                      {INDEX_AIS.map((ai) => (
                        <th key={ai} className={`${thClass} text-right`}>
                          {ai}
                        </th>
                      ))}
                      <th className={`${thClass} text-right`}>Change</th>
                    </tr>
                  </thead>
                  <tbody className={tbodyClass}>
                    {month.rows.map((r) => (
                      <tr key={r.brand} className={trClass}>
                        <td className={`${tdMutedClass} tabular-nums`}>{month.rows.findIndex((x) => x.score === r.score) + 1}</td>
                        <td className={`${tdClass} font-medium`}>{r.brand}</td>
                        <td className={`${tdClass} text-right font-semibold tabular-nums`}>{r.score}%</td>
                        {INDEX_AIS.map((ai) => (
                          <td key={ai} className={`${tdMutedClass} text-right tabular-nums`}>
                            {r.byAi[ai]}%
                          </td>
                        ))}
                        <td className={`${tdMutedClass} text-right tabular-nums`}>{r.change === null ? "New" : Math.abs(r.change) < STEADY_BELOW_POINTS ? "Steady" : r.change > 0 ? `▲ ${r.change}` : `▼ ${-r.change}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </Panel>
            <ReviewPanel nicheId={niche.id} month={month} brands={niche.brands} />
          </div>
        ))}

      {tab === "questions" && <QuestionsEditor nicheId={niche.id} version={niche.questionVersion} questions={niche.questions.map((q) => q.text)} target={QUESTIONS_PER_NICHE} brands={niche.brands} />}

      {tab === "customers" && (
        <NicheCustomers nicheId={niche.id} customers={await loadNicheCustomers(db, niche.id)} brands={niche.brands} projectsBase={`${ADMIN_BASE}/product/projects`} />
      )}

      {tab === "brands" && <BrandListEditor nicheId={niche.id} brands={niche.brands} ignoredNames={niche.ignoredNames} />}

      {tab === "runs" && (
        <Panel flush title="Runs" subtitle="Two runs a month, about two weeks apart, scored together. Started from /api/cron/brand-index.">
          <TableWrap>
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>Run</th>
                  <th className={thClass}>Started</th>
                  <th className={thClass}>Status</th>
                  <th className={`${thClass} text-right`}>Answers</th>
                  <th className={`${thClass} text-right`}>AI cost</th>
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {niche.runs.length === 0 && (
                  <tr>
                    <td colSpan={5} className={tdMutedClass}>
                      No runs yet.
                    </td>
                  </tr>
                )}
                {niche.runs.map((r) => {
                  const s = RUN_STATUS[r.status] ?? { label: r.status, tone: "gray" as const };
                  return (
                    <tr key={r.id} className={trClass}>
                      <td className={`${tdClass} font-medium`}>{r.label}</td>
                      <td className={tdMutedClass}>{r.startedAt ? new Date(r.startedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–"}</td>
                      <td className={tdClass}>
                        <StatusPill tone={s.tone}>{s.label}</StatusPill>
                      </td>
                      <td className={`${tdClass} text-right tabular-nums`}>
                        {r.answers}/{QUESTIONS_PER_NICHE * INDEX_AIS.length}
                      </td>
                      <td className={`${tdClass} text-right tabular-nums`}>${r.cost.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      )}
    </div>
  );
}
