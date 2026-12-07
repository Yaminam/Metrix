import { notFound } from "next/navigation";
import { createServiceClient } from "@/server/supabase/service";
import { getDashboardReportData } from "@/server/reports/dashboard-report";
import { ReportShell } from "@/features/reports/components/report-shell";
import { loadBranding } from "@/lib/reports/branding";
import { orgSharingAllowed, shareExpired } from "@/server/reports/share-access";
import { DashboardReportView } from "@/features/reports/components/dashboard-report-view";
import { withinRateLimit, clientIp } from "@/server/security/rate-limit";
import { looksLikeShareToken } from "@/server/reports/share-access";

// A customer's brand data behind an unguessable token, not content meant to
// rank — never let it get indexed or shown in search results even though
// the route itself is public (no login).
// The token is in the URL, so never send it onward in a Referer header.
export const metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer" as const,
};

// Public, no-login report view. Unlike every other page under src/app,
// authorization here is NOT via RLS + a session — there is no session. The
// token itself is the credential, checked explicitly below, then every
// subsequent read uses the service-role client (see
// src/app/api/cron/run-checks/route.ts for the only other precedent in this
// codebase for a token-gated, service-role-backed route).
function nowIso() {
  return new Date().toISOString();
}

export default async function PublicReportPage(props: { params: Promise<{ shareToken: string }> }) {
  const { shareToken } = await props.params;
  // Tokens are 32 base64url characters. Anything else cannot exist, so skip the database entirely.
  if (!looksLikeShareToken(shareToken)) notFound();
  // A public page that runs about 20 queries per view: cap views per visitor so a link cannot be
  // used to hammer the database.
  // (No address at all would put every visitor in one bucket, so those views are not limited.)
  const ip = await clientIp();
  if (ip !== "unknown" && !(await withinRateLimit(`report-view:${ip}`, 120, 3600))) notFound();
  const supabase = createServiceClient();

  const { data: share } = await supabase
    .from("report_shares")
    .select("project_id, org_id, window_days, revoked_at, expires_at")
    .eq("token", shareToken)
    .maybeSingle();

  if (!share || share.revoked_at || shareExpired(share.expires_at)) notFound();

  const { data: project } = await supabase
    .from("projects")
    .select("id, org_id, brand_name, domain, brand_aliases")
    .eq("id", share.project_id)
    .single();

  // The share row and the project must agree on the org (see migration 0051).
  if (!project || project.org_id !== share.org_id) notFound();
  // Share links are a paid feature: a link stops working while the workspace is on the free plan or
  // suspended (the same rule the client portal uses), even if it has not expired yet.
  if (!(await orgSharingAllowed(supabase, project.org_id))) notFound();

  const [data, { data: competitorRows }] = await Promise.all([
    getDashboardReportData(supabase, project.org_id, project.id, project.domain, share.window_days, { generate: false }),
    supabase.from("competitors").select("name").eq("project_id", project.id),
  ]);

  const brandNames = [project.brand_name, ...((project.brand_aliases as string[] | null) ?? [])].filter(
    (n): n is string => Boolean(n && n.trim()),
  );
  const competitorNames = (competitorRows ?? []).map((c) => c.name);

  return (
    <ReportShell
      branding={await loadBranding(supabase, project.org_id)}
      orgId={project.org_id}
      projectId={project.id}
      brandName={project.brand_name}
      domain={project.domain}
      reportSubtitle="AI visibility report"
      reportTitle="Whole-brand overview"
      windowDays={share.window_days}
      generatedAt={nowIso()}
      backHref={null}
    >
      <DashboardReportView data={data} brandNames={brandNames} competitorNames={competitorNames} />
    </ReportShell>
  );
}
