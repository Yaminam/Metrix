import { notFound } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { getUserWorkspaces, getLastViewedProject } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { BillingView } from "@/features/billing/components/billing-view";
import { loadBillingView } from "@/server/billing/page-data";

// A workspace is billed to an account (0076): this page shows that account's plan and shared credits.
export default async function BillingPage(props: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await props.params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Readable only by members of the workspace (RLS), which is what lets them see who it is billed to.
  const { data: org } = await supabase.from("orgs").select("id, name, plan, billing_account_id").eq("id", orgId).single();
  if (!org) notFound();

  const [workspaces, lastProject, view] = await Promise.all([
    getUserWorkspaces(supabase, user?.id),
    getLastViewedProject(supabase, orgId),
    loadBillingView(org.billing_account_id as string, user?.id),
  ]);
  if (!view) notFound();

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={lastProject?.id}
      activeNav="billing"
      breadcrumbs={lastProject
        ? [{ label: lastProject.brand_name, href: `/orgs/${orgId}/projects/${lastProject.id}` }, { label: "Billing" }]
        : [{ label: "Billing" }]}
      userEmail={user?.email ?? ""}
    >
      <BillingView {...view} />
    </AppShell>
  );
}
