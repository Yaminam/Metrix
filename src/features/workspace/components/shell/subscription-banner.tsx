import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { createClient } from "@/server/supabase/server";
import { computeSubscriptionState, reconcileOrgSubscription, SUBSCRIPTION_COLUMNS, type OrgSubscriptionRow } from "@/server/billing/subscription";

// Reads the caller's own org through RLS (never the service role) and shows
// only what the customer needs: no internal notes, no ledger.
export async function SubscriptionBanner({ orgId }: { orgId: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("orgs").select(SUBSCRIPTION_COLUMNS).eq("id", orgId).maybeSingle();
  if (!data) return null;

  const s = computeSubscriptionState(data as OrgSubscriptionRow);
  // A lapse (or a payment) that hasn't been applied yet is applied the first
  // time anyone in the org loads a page - no scheduler needed for correctness.
  if (s.status !== "none" && s.effectivePlan !== data.plan) await reconcileOrgSubscription(orgId);
  const billing = `/orgs/${orgId}/billing`;

  let tone: "amber" | "red" | null = null;
  let text = "";
  if (s.status === "due_soon" && s.daysToDue !== null) {
    tone = "amber";
    text =
      s.daysToDue === 0
        ? `Your ${s.paidPlan} plan payment is due today.`
        : `Your ${s.paidPlan} plan payment is due in ${s.daysToDue} day${s.daysToDue === 1 ? "" : "s"} (${s.paidThrough}).`;
  } else if (s.status === "grace") {
    tone = "amber";
    text = `Payment is overdue. Your ${s.paidPlan} plan stays active until ${s.graceEndsOn}, then your workspaces return to the free plan.`;
  } else if (s.status === "expired") {
    tone = "red";
    text = "Your subscription has lapsed, so your workspaces are on the free plan. Existing data is kept; new checks run within free-plan limits.";
  } else if (s.cycle === "annual" && s.status === "active" && !s.fullyPaid && data.payment_reminders_from && new Date().toISOString().slice(0, 10) >= data.payment_reminders_from) {
    tone = "amber";
    text = `Your annual plan is part-paid (${s.monthsPaid ?? 0} of 12 months). Coverage runs to ${s.paidThrough}.`;
  }
  if (!tone) return null;

  return (
    <div
      role="status"
      className={`mb-6 flex items-start gap-3 rounded-xl border px-4 py-3 text-[13.5px] ${
        tone === "red" ? "border-red/30 bg-red-wash text-text" : "border-amber/30 bg-amber/10 text-text"
      }`}
    >
      <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${tone === "red" ? "text-red" : "text-amber"}`} />
      <p className="min-w-0 flex-1">{text}</p>
      <Link href={billing} className="shrink-0 font-medium underline underline-offset-4">
        Billing
      </Link>
    </div>
  );
}
