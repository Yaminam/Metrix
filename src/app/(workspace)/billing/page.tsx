import { notFound, redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { getUserWorkspaces } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { BillingView } from "@/features/billing/components/billing-view";
import { ensureAccountForUser } from "@/server/billing/account";
import { loadBillingView } from "@/server/billing/page-data";

// The signed-in person's own plan and credits (0076). Works with no workspace at all: buy a plan
// first, then every workspace created afterwards shares it.
export default async function AccountBillingPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : null);
  const checkoutReturn = sp.checkout === "done" ? { paymentId: one(sp.payment_id), subscriptionId: one(sp.subscription_id), status: one(sp.status) } : null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/billing");

  const accountId = await ensureAccountForUser(createServiceClient(), user.id);
  const [workspaces, view] = await Promise.all([getUserWorkspaces(supabase, user.id), loadBillingView(accountId, user.id)]);
  if (!view) notFound();

  return (
    <AppShell workspace={null} workspaces={workspaces} activeNav="billing" breadcrumbs={[{ label: "Billing" }]} userEmail={user.email ?? ""}>
      <BillingView {...view} checkoutReturn={checkoutReturn} />
    </AppShell>
  );
}
