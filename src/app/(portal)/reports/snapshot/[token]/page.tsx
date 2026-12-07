import { notFound } from "next/navigation";
import { createServiceClient } from "@/server/supabase/service";
import { ReportShell } from "@/features/reports/components/report-shell";
import { SnapshotReportView } from "@/features/reports/components/snapshot-report-view";
import { loadBranding } from "@/lib/reports/branding";
import { looksLikeShareToken, orgSharingAllowed, shareExpired } from "@/server/reports/share-access";
import { withinRateLimit, clientIp } from "@/server/security/rate-limit";
import type { SnapshotData } from "@/lib/reports/snapshot";

// A client's frozen monthly report behind an unguessable token: never indexed, token never sent onward.
export const metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer" as const,
};

// Public, no-login snapshot view. As with /reports/[shareToken], the token is the credential; it is
// checked here and every read uses the service-role client. A snapshot is stored JSON, so a view costs
// a couple of reads, not the live report's ~20 queries.
export default async function PublicSnapshotPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  if (!looksLikeShareToken(token)) notFound();
  const ip = await clientIp();
  if (ip !== "unknown" && !(await withinRateLimit(`snapshot-view:${ip}`, 240, 3600))) notFound();
  const db = createServiceClient();

  const { data: snap } = await db
    .from("report_snapshots")
    .select("org_id, project_id, data, created_at, share_expires_at")
    .eq("share_token", token)
    .maybeSingle();
  if (!snap || shareExpired(snap.share_expires_at as string | null)) notFound();

  const { data: project } = await db.from("projects").select("id, org_id, brand_name, domain").eq("id", snap.project_id).maybeSingle();
  if (!project || project.org_id !== snap.org_id) notFound();
  // Paid plan and not suspended, checked on every view (see /reports/[shareToken]).
  if (!(await orgSharingAllowed(db, project.org_id as string))) notFound();
  const data = snap.data as SnapshotData;

  return (
    <ReportShell
      branding={await loadBranding(db, project.org_id as string)}
      orgId={project.org_id as string}
      projectId={project.id as string}
      brandName={project.brand_name as string}
      domain={project.domain as string | null}
      reportSubtitle="Monthly AI visibility report"
      reportTitle={data.period.label}
      windowDays={30}
      periodLabel={data.period.label}
      generatedAt={snap.created_at as string}
      backHref={null}
    >
      <SnapshotReportView data={data} />
    </ReportShell>
  );
}
