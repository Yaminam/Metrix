import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Building2, CalendarClock, CreditCard, CircleDollarSign, Hourglass, Plus, TriangleAlert } from "lucide-react";
import { Avatar, Donut, EmptyState, KpiCard, PageHeader, PlanPill, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { emailConfigured } from "@/server/email/send";
import { QueueButtons } from "./queue-buttons";
import { computeSubscriptionState, reconcileAllSubscriptions, SUBSCRIPTION_COLUMNS, type OrgSubscriptionRow } from "@/server/billing/subscription";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Billing - Staff",
  robots: { index: false, follow: false },
};

const STATUS_LABEL = { none: "-", active: "Active", due_soon: "Due soon", grace: "In grace", expired: "Expired" } as const;
const STATUS_TONE = { none: "gray", active: "green", due_soon: "amber", grace: "amber", expired: "red" } as const;

export default async function StaffBillingPage(props: { searchParams: Promise<{ status?: string }> }) {
  await requireStaffPage();
  const { status } = await props.searchParams;
  // Applies any lapses and queues due reminders before showing the numbers.
  await reconcileAllSubscriptions();

  const supabase = createServiceClient();
  const [{ data: orgs }, { count: pendingReminders }, { data: planLimits }] = await Promise.all([
    supabase.from("orgs").select(`${SUBSCRIPTION_COLUMNS}, name`).in("subscription_source", ["manual", "razorpay", "dodo"]).not("paid_through", "is", null),
    supabase.from("billing_reminders").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("plan_limits").select("plan, monthly_price_usd"),
  ]);

  const rows = (orgs ?? [])
    .map((o) => ({ org: o as unknown as OrgSubscriptionRow & { name: string }, state: computeSubscriptionState(o as unknown as OrgSubscriptionRow) }))
    .sort((a, b) => (a.state.daysToDue ?? 0) - (b.state.daysToDue ?? 0));
  const count = (s: string) => rows.filter((r) => r.state.status === s).length;
  const shown = status && status in STATUS_LABEL ? rows.filter((r) => r.state.status === status) : rows;

  const priceByPlan = new Map((planLimits ?? []).map((p) => [p.plan as string, Number(p.monthly_price_usd ?? 0)]));
  const paying = rows.filter((r) => ["active", "due_soon", "grace"].includes(r.state.status));
  const mrr = paying.reduce((a, r) => a + (priceByPlan.get(r.state.paidPlan as string) ?? 0), 0);
  const planCounts = new Map<string, number>();
  for (const r of paying) planCounts.set(r.state.paidPlan as string, (planCounts.get(r.state.paidPlan as string) ?? 0) + 1);
  const planColor: Record<string, string> = { starter: "var(--color-engine-gemini)", pro: "var(--color-engine-grok)", advanced: "var(--color-chart-positive)", agency: "var(--color-amber)", trial: "var(--color-text-faint)" };
  const segments = [...planCounts.entries()].map(([label, value]) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), value, color: planColor[label] ?? "var(--color-text-faint)" }));
  const queued = pendingReminders ?? 0;

  const cardLink = "block rounded-2xl transition-shadow hover:shadow-md";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing"
        description="Manually managed subscriptions, ordered by what needs attention first. No payment provider is connected. Staff record payments, and coverage, reminders and the return to the free plan follow from the dates."
        actions={
          <Link href={`${ADMIN_BASE}/customers/new`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-text px-3.5 text-[13px] font-medium text-paper hover:opacity-90">
            <Plus className="h-4 w-4" />
            New customer
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Link href={`${ADMIN_BASE}/billing?status=active`} className={cardLink}>
          <KpiCard label="Paying organisations" value={paying.length} icon={Building2} hint={`${count("active")} active`} />
        </Link>
        <KpiCard label="Estimated MRR" value={`$${mrr.toLocaleString()}`} icon={CircleDollarSign} tone="good" hint="from plan prices" />
        <Link href={`${ADMIN_BASE}/billing?status=due_soon`} className={cardLink}>
          <KpiCard label="Due within 7 days" value={count("due_soon")} icon={CalendarClock} tone={count("due_soon") > 0 ? "warn" : "neutral"} />
        </Link>
        <Link href={`${ADMIN_BASE}/billing?status=grace`} className={cardLink}>
          <KpiCard label="In grace period" value={count("grace")} icon={Hourglass} tone={count("grace") > 0 ? "warn" : "neutral"} />
        </Link>
        <Link href={`${ADMIN_BASE}/billing?status=expired`} className={cardLink}>
          <KpiCard label="Lapsed to free plan" value={count("expired")} icon={TriangleAlert} tone={count("expired") > 0 ? "bad" : "neutral"} />
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title="Reminder queue"
          subtitle="Customers also see reminders as in-app banners."
          action={<StatusPill tone={queued > 0 ? "amber" : "green"}>{queued} queued</StatusPill>}
        >
          <QueueButtons pending={queued} emailReady={emailConfigured()} />
        </Panel>
        <Panel title="Paying by plan">
          {segments.length > 0 ? <Donut segments={segments} size={112} center={<span className="text-[20px] font-bold text-text tabular-nums">{paying.length}</span>} /> : <p className="text-[13px] text-text-muted">No paying organisations yet.</p>}
        </Panel>
      </div>

      <Panel
        flush
        title="Subscriptions"
        subtitle={status && status in STATUS_LABEL ? `Filtered to: ${STATUS_LABEL[status as keyof typeof STATUS_LABEL]}` : `${rows.length} managed`}
        action={
          status ? (
            <Link href={`${ADMIN_BASE}/billing`} className="text-text-muted underline underline-offset-4 hover:text-text">
              Clear filter
            </Link>
          ) : undefined
        }
      >
        {shown.length === 0 ? (
          <EmptyState title={`No managed subscriptions${status ? " in this state" : " yet"}`} hint="Add one from an organisation's Billing tab, or create a customer." icon={CreditCard} />
        ) : (
          <TableWrap>
            <table className={`${tableClass} min-w-[820px]`}>
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>Organisation</th>
                  <th className={thClass}>Plan</th>
                  <th className={thClass}>Billing</th>
                  <th className={thClass}>Covered through</th>
                  <th className={thClass}>Due</th>
                  <th className={thClass}>Term</th>
                  <th className={thClass}>Status</th>
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {shown.map(({ org, state }) => (
                  <tr key={org.id} className={trClass}>
                    <td className={tdClass}>
                      <Link href={`${ADMIN_BASE}/organizations/${org.id}?tab=billing`} className="flex items-center gap-2.5 font-medium hover:underline">
                        <Avatar name={org.name} size={26} />
                        {org.name}
                      </Link>
                    </td>
                    <td className={tdClass}>
                      <PlanPill plan={state.paidPlan as string} />
                    </td>
                    <td className={`${tdMutedClass} capitalize`}>{state.cycle}</td>
                    <td className={`${tdClass} tabular-nums`}>{state.paidThrough}</td>
                    <td className={`${tdMutedClass} tabular-nums`}>{state.daysToDue === null ? "-" : state.daysToDue >= 0 ? `in ${state.daysToDue}d` : `${-state.daysToDue}d overdue`}</td>
                    <td className={`${tdMutedClass} text-[12.5px]`}>{state.cycle === "annual" ? (state.fullyPaid ? "Paid in full" : `${state.monthsPaid ?? 0}/12 paid`) : "Monthly"}</td>
                    <td className={tdClass}>
                      <StatusPill tone={STATUS_TONE[state.status]}>{STATUS_LABEL[state.status]}</StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
