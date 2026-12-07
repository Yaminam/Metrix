import { WorkspaceOnboarding } from "@/features/workspace/components/workspace-onboarding";
import { WorkspacePicker } from "@/features/workspace/components/workspace-picker";
import { loadStudioData } from "./data";
import { PendingInvites } from "@/features/workspace/components/pending-invites";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { redirect } from "next/navigation";
import { clientBrands } from "@/server/workspace/client-portal";

// New users (no workspace yet) get the horizontal onboarding deck; everyone
// else gets the workspace list.
export default async function DashboardPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await props.searchParams;
  const data = await loadStudioData();

  // Invitations addressed to this account's confirmed email (matched in the database).
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const { data: inviteRows } = user ? await createServiceClient().rpc("pending_invites_for_user", { p_user_id: user.id }) : { data: [] };
  const invites = ((inviteRows ?? []) as { id: string; org_name: string; role: string }[]).map((r) => ({ id: r.id, orgName: r.org_name, role: r.role }));

  if (data.workspaces.length === 0) {
    // A client invited to view brands (and with no workspace of their own) goes to the client portal.
    if (invites.length === 0 && (await clientBrands(createServiceClient(), user)).length > 0) redirect("/client");
    return (
      <>
        <PendingInvites invites={invites} />
        <WorkspaceOnboarding
          userEmail={data.userEmail}
          userName={data.userName}
          error={error}
          activePlan={data.account && data.account.plan !== "trial" ? { plan: data.account.plan, credits: data.account.creditsLeft } : null}
        />
      </>
    );
  }

  return (
    <>
      <PendingInvites invites={invites} />
      <WorkspacePicker
        workspaces={data.workspaces}
        userEmail={data.userEmail}
        userName={data.userName}
        error={error}
        atFreePlanLimit={data.atFreePlanLimit}
        account={data.account}
      />
    </>
  );
}
