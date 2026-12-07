import Link from "next/link";
import { CircleDollarSign, ClipboardCheck, Inbox, Layers } from "lucide-react";
import { KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { requireStaffPage } from "@/server/staff/staff";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { createServiceClient } from "@/server/supabase/service";
import { COST_PER_NICHE_MONTH, NICHE_STATUS } from "@/lib/brand-index/model";
import { listNicheOptions, listNiches, loadIndustryRequests } from "@/server/brand-index/data";
import { IndustryRequests } from "./link-editors";
import { AddNiche } from "./add-niche";

export const metadata = {
  title: "Brand Index - Staff",
  robots: { index: false, follow: false },
};

export default async function StaffBrandIndexPage() {
  await requireStaffPage();
  const db = createServiceClient();
  const [niches, requests, options] = await Promise.all([listNiches(db), loadIndustryRequests(db), listNicheOptions(db)]);
  const toReview = niches.filter((n) => n.status === "in_review" || n.status === "needs_questions");
  const base = `${ADMIN_BASE}/product/brand-index`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Brand Index"
        description="Monthly ranking of the brands AI assistants recommend, per niche and market. Add niches, approve their questions, review each month's results and publish them."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Niches" value={niches.length} icon={Layers} hint={`${niches.filter((n) => n.status === "published").length} published`} />
        <KpiCard label="Needs you" value={toReview.length} icon={ClipboardCheck} tone={toReview.length ? "warn" : "neutral"} hint="questions or results to review" />
        <KpiCard label="Waiting brands" value={requests.length} icon={Inbox} tone={requests.length ? "warn" : "neutral"} hint="asked for an industry that isn't live" />
        <KpiCard label="AI cost" value={`$${(niches.length * COST_PER_NICHE_MONTH).toFixed(2)}`} icon={CircleDollarSign} hint={`a month · $${COST_PER_NICHE_MONTH} per niche`} />
      </div>

      <IndustryRequests requests={requests} niches={options} />

      <AddNiche cost={COST_PER_NICHE_MONTH} base={base} />

      <Panel flush title="Niches">
        <TableWrap>
          <table className={`${tableClass} min-w-[760px]`}>
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>Niche</th>
                <th className={thClass}>Market</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Brands ranked</th>
                <th className={`${thClass} text-right`}>Questions</th>
                <th className={thClass}>Month</th>
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {niches.length === 0 && (
                <tr>
                  <td colSpan={6} className={tdMutedClass}>
                    No niches yet. Add the first one above.
                  </td>
                </tr>
              )}
              {niches.map((n) => (
                <tr key={n.id} className={trClass}>
                  <td className={tdClass}>
                    <Link href={`${base}/${n.id}`} className="font-medium hover:underline">
                      {n.name}
                    </Link>
                    <p className="text-[12px] text-text-faint">
                      {n.sector} › {n.industry}
                    </p>
                  </td>
                  <td className={tdMutedClass}>{n.market}</td>
                  <td className={tdClass}>
                    <StatusPill tone={NICHE_STATUS[n.status].tone}>{NICHE_STATUS[n.status].label}</StatusPill>
                  </td>
                  <td className={`${tdClass} text-right tabular-nums`}>{n.brandsRanked || "–"}</td>
                  <td className={`${tdMutedClass} text-right tabular-nums`}>
                    {n.questions || "–"}
                    {n.questionVersion > 0 && <span className="ml-1 text-text-faint">v{n.questionVersion}</span>}
                  </td>
                  <td className={tdMutedClass}>{n.month ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}
