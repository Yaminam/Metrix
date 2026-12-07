import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { createServiceClient } from "@/server/supabase/service";
import { EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { SentryTestButton } from "./sentry-test-button";
import { requireStaffPage } from "@/server/staff/staff";
import Link from "next/link";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { readProviderHealth } from "@/server/spend/provider-budget";
import { attentionItems, ProviderHealthGrid } from "@/features/staff/components/provider-health";

export const metadata = {
  title: "Operations - Staff",
  robots: { index: false, follow: false },
};

// The server crontab fires the daily job at 21:30 UTC (03:00 IST).
const RUN_HOUR_UTC = 21;
const RUN_MIN_UTC = 30;

function nextRun(now: Date) {
  const t = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), RUN_HOUR_UTC, RUN_MIN_UTC));
  if (t <= now) t.setUTCDate(t.getUTCDate() + 1);
  return t;
}
const fmt = (d: Date | string) => new Date(d).toISOString().slice(0, 16).replace("T", " ") + " UTC";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px]">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

type Run = { id: string; started_at: string; finished_at: string | null; ok: boolean | null; summary: { reminders?: { sent?: number; failed?: number }; trialEmails?: { ending?: number; expired?: number } } | null; error: string | null };

export default async function StaffOperationsPage() {
  await requireStaffPage();
  const cronConfigured = Boolean(process.env.CRON_SECRET);
  const sentryConfigured = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN);
  const isProd = process.env.NODE_ENV === "production";
  const now = new Date();

  const { data } = await createServiceClient().from("cron_runs").select("id, started_at, finished_at, ok, summary, error").order("started_at", { ascending: false }).limit(10);
  const runs = (data ?? []) as Run[];
  const since = new Date(now.getTime() - 86_400_000).toISOString();
  const { data: recentRuns } = await createServiceClient().from("runs").select("status").gte("created_at", since).limit(1000);
  const runs24h = { total: (recentRuns ?? []).length, failed: (recentRuns ?? []).filter((r) => r.status === "failed").length };
  const providerHealth = await readProviderHealth(createServiceClient(), now);
  const providerAttention = attentionItems(providerHealth);
  const last = runs[0];
  const hoursSince = last ? (now.getTime() - new Date(last.started_at).getTime()) / 3_600_000 : null;
  const healthy = Boolean(last && last.ok && hoursSince !== null && hoursSince < 26);
  const lastFailed = Boolean(last && last.ok === false);
  const schedTone = healthy ? "green" : lastFailed ? "red" : "amber";
  const schedLabel = healthy ? "Running on schedule" : lastFailed ? "Last run failed" : last ? "No run in the last 26 hours" : "Waiting for first run";
  const upcoming = nextRun(now);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scheduler & Errors"
        description="Live status of the daily housekeeping job (no checks run on a timer) and of error tracking."
        meta={
          <>
            <StatusPill tone={schedTone}>{schedLabel}</StatusPill>
            <StatusPill tone={sentryConfigured && isProd ? "green" : "amber"}>{sentryConfigured ? (isProd ? "Error tracking on" : "Error tracking (production only)") : "Error tracking off"}</StatusPill>
          </>
        }
      />

      {providerAttention.length > 0 && (
        <p className={`rounded-xl px-4 py-2.5 text-[13px] font-medium ${providerAttention.some((a) => a.pill !== "low") ? "bg-red-wash text-red" : "bg-amber-wash text-amber"}`}>
          Provider attention: {providerAttention.map((a) => `${a.label} (${a.pill === "exhausted" ? "budget used up" : a.pill === "low" ? "budget low" : "last test failed"})`).join(", ")}.{" "}
          <Link href={`${ADMIN_BASE}/spend`} className="underline underline-offset-2">Manage budgets</Link>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Last run" value={last ? fmt(last.started_at).slice(5, 16) : "Never"} icon={Clock} hint={last ? `${Math.round(hoursSince ?? 0)}h ago` : "no runs recorded"} tone={healthy ? "good" : "warn"} />
        <KpiCard label="Next run" value={fmt(upcoming).slice(5, 16)} icon={Clock} hint="03:00 IST daily" />
        <KpiCard label="Emails in last job" value={(last?.summary?.reminders?.sent ?? 0) + (last?.summary?.trialEmails?.ending ?? 0) + (last?.summary?.trialEmails?.expired ?? 0)} icon={CheckCircle2} hint="payment and trial emails" />
        <KpiCard label="Customer runs (24h)" value={runs24h.total} icon={XCircle} tone={runs24h.failed > 0 ? "warn" : "neutral"} hint={`${runs24h.failed} failed, started by customers`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel flush title="Daily job" action={<StatusPill tone={cronConfigured ? "green" : "amber"}>{cronConfigured ? "Secret configured" : "No secret"}</StatusPill>}>
          <dl className="divide-y divide-line">
            <Item label="Endpoint"><span className="font-mono text-[12.5px] text-text">POST /api/cron/run-checks</span></Item>
            <Item label="Authentication"><span className="text-text">Bearer token (CRON_SECRET)</span></Item>
            <Item label="Trigger"><span className="text-text">Server crontab, daily 21:30 UTC (03:00 IST)</span></Item>
            <Item label="Does"><span className="text-text-muted">Plan lapses, payment and trial emails, and re-analysis. It never runs checks: runs start only when a customer clicks Run</span></Item>
          </dl>
        </Panel>

        <Panel
          flush
          title="Error tracking"
          action={<StatusPill tone={sentryConfigured && isProd ? "green" : "amber"}>{sentryConfigured ? (isProd ? "Active" : "Dev build: inactive") : "Not configured"}</StatusPill>}
        >
          <dl className="divide-y divide-line">
            <Item label="Provider"><span className="text-text">Sentry, project visibility-os-web</span></Item>
            <Item label="Captures"><span className="text-text-muted">Server errors, browser crashes, failed daily runs</span></Item>
            <Item label="Privacy"><span className="text-text-muted">No session replay. Cookies, request bodies and emails removed</span></Item>
            <Item label="Verify"><SentryTestButton /></Item>
          </dl>
        </Panel>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-text">Provider health</h2>
        <Link href={`${ADMIN_BASE}/spend`} className="text-[12.5px] text-text-muted underline underline-offset-2 hover:text-text">Record a top-up</Link>
      </div>
      <ProviderHealthGrid rows={providerHealth} editable={false} />

      <Panel flush title="Recent runs" subtitle="Last 10 executions of the daily job">
        {runs.length === 0 ? (
          <EmptyState title="No runs recorded yet" hint="The first run appears after the next 03:00 IST trigger." icon={Clock} />
        ) : (
          <TableWrap>
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr><th className={thClass}>Started</th><th className={thClass}>Duration</th><th className={thClass}>Result</th><th className={`${thClass} text-right`}>Reminders</th><th className={`${thClass} text-right`}>Trial emails</th></tr>
              </thead>
              <tbody className={tbodyClass}>
                {runs.map((r) => {
                  const secs = r.finished_at ? Math.round((new Date(r.finished_at).getTime() - new Date(r.started_at).getTime()) / 1000) : null;
                  return (
                    <tr key={r.id} className={trClass}>
                      <td className={`${tdClass} whitespace-nowrap tabular-nums`}>{fmt(r.started_at)}</td>
                      <td className={`${tdMutedClass} tabular-nums`}>{secs === null ? "running" : secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`}</td>
                      <td className={tdClass}>{r.ok === null ? <StatusPill tone="blue">Running</StatusPill> : r.ok ? <StatusPill tone="green">Success</StatusPill> : <span title={r.error ?? ""}><StatusPill tone="red">Failed</StatusPill></span>}</td>
                      <td className={`${tdMutedClass} text-right tabular-nums`}>{r.summary?.reminders?.sent ?? "-"}</td>
                      <td className={`${tdMutedClass} text-right tabular-nums`}>{r.summary ? (r.summary.trialEmails?.ending ?? 0) + (r.summary.trialEmails?.expired ?? 0) : "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
