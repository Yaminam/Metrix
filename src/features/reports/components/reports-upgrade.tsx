import Link from "next/link";
import { REPORTS_UPGRADE_MESSAGE } from "@/lib/reports/plan-gate";

// Shown in place of a report on the free trial. Reports, exports and share links are paid features.
export function ReportsUpgrade({ orgId }: { orgId: string }) {
  return (
    <div className="mx-auto max-w-lg px-6 py-20 text-center">
      <h1 className="font-display text-[28px] font-extrabold tracking-[-0.03em] text-text">Reports are on paid plans</h1>
      <p className="mt-3 text-[15px] text-text-muted">{REPORTS_UPGRADE_MESSAGE}</p>
      <Link href={`/orgs/${orgId}/billing`} className="mt-6 inline-flex h-11 items-center rounded-xl bg-signal px-5 text-[14px] font-semibold text-white transition-colors hover:bg-signal-strong">
        See plans
      </Link>
    </div>
  );
}
