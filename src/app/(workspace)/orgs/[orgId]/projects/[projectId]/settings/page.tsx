import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getProjectContext } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ErrorBanner, SuccessBanner } from "@/components/ui/app-kit";
import { BrandSettingsView } from "@/features/settings/components/brand-settings-view";
import { SnapshotEmailSettings } from "@/features/settings/components/snapshot-email-settings";
import { SlackSettings } from "@/features/settings/components/slack-settings";
import { ClientAccessCard } from "@/features/settings/components/client-access-card";
import { reportsAllowed } from "@/lib/reports/plan-gate";

export default async function BrandSettingsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { error, success } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [{ data: membership }, { data: aliasRows }, { data: scheduleRow }] =
    await Promise.all([
      user
        ? supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).single()
        : Promise.resolve({ data: null }),
      supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId).order("domain"),
      supabase.from("projects").select("snapshot_email_enabled, snapshot_recipients").eq("id", projectId).maybeSingle(),
    ]);
  // Explicit columns: the webhook URL itself is not readable by signed-in users (0074).
  const { data: slackRow } = await supabase
    .from("slack_destinations")
    .select("label, send_alerts, send_digest, last_sent_at, last_error")
    .eq("project_id", projectId)
    .maybeSingle();
  const { data: clientRows } = await supabase
    .from("client_access")
    .select("id, email, last_seen_at")
    .eq("project_id", projectId)
    .is("revoked_at", null)
    .order("created_at", { ascending: true });

  const canManage = membership?.role === "owner" || membership?.role === "admin";

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="brand"
      breadcrumbs={[
        { label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` },
        { label: "Settings" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Brand</h1>
            <p className="mt-1 text-sm text-text-muted">Manage your brand name, website, and market settings for AI visibility checks.</p>
          </div>
          <Link
            href={`/orgs/${orgId}/settings`}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-canvas"
          >
            Workspace settings
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {error && <ErrorBanner message={error} />}
        {success && <SuccessBanner message="Saved." />}

        <BrandSettingsView
          orgId={orgId}
          projectId={projectId}
          brandName={project.brand_name}
          website={project.domain}
          country={project.country}
          timezone={project.timezone}
          aliases={(aliasRows ?? []).map((a) => a.domain)}
          brandPaths={(project.brand_paths as string[] | null) ?? []}
          canManage={canManage}
        />

        <SnapshotEmailSettings
          orgId={orgId}
          projectId={projectId}
          enabled={Boolean(scheduleRow?.snapshot_email_enabled)}
          recipients={(scheduleRow?.snapshot_recipients as string[] | null) ?? []}
          canManage={canManage}
          paid={reportsAllowed(org.plan)}
        />

        <ClientAccessCard
          orgId={orgId}
          projectId={projectId}
          canManage={canManage}
          paid={reportsAllowed(org.plan)}
          clients={(clientRows ?? []).map((c) => ({ id: c.id as string, email: c.email as string, lastSeenAt: (c.last_seen_at as string | null) ?? null }))}
        />

        <SlackSettings
          orgId={orgId}
          projectId={projectId}
          canManage={canManage}
          slack={
            slackRow
              ? {
                  label: (slackRow.label as string | null) ?? null,
                  sendAlerts: Boolean(slackRow.send_alerts),
                  sendDigest: Boolean(slackRow.send_digest),
                  lastSentAt: (slackRow.last_sent_at as string | null) ?? null,
                  lastError: (slackRow.last_error as string | null) ?? null,
                }
              : null
          }
        />
      </div>
    </AppShell>
  );
}
