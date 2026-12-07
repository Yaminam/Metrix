"use server";

import { sendAccountDeletedEmail } from "@/server/email/messages";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { withinRateLimit } from "@/server/security/rate-limit";
import { stopAccountAutoRenew } from "@/server/billing/account-deletion";

// Permanently deletes the signed-in user's account. A workspace is deleted
// with it only if they're its sole member; a shared workspace is never
// removed out from under other people - they must hand it over first.
export async function deleteMyAccount(confirmEmail: string): Promise<{ ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  if (confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) return { ok: false, error: "Type your account email exactly to confirm." };
  if (!(await withinRateLimit(`delete-account:${user.id}`, 3, 3600))) return { ok: false, error: "Too many attempts. Try again later." };

  const service = createServiceClient();
  const { data: mine } = await service.from("org_members").select("org_id, role").eq("user_id", user.id);
  const soleOrgs: string[] = [];

  for (const m of mine ?? []) {
    const { data: members } = await service.from("org_members").select("user_id, role").eq("org_id", m.org_id);
    const others = (members ?? []).filter((x) => x.user_id !== user.id);
    if (others.length === 0) {
      soleOrgs.push(m.org_id);
    } else if (m.role === "owner" && !others.some((x) => x.role === "owner")) {
      const { data: org } = await service.from("orgs").select("name").eq("id", m.org_id).maybeSingle();
      return { ok: false, error: `You're the only owner of "${org?.name ?? "a shared workspace"}". Make someone else an owner, or remove the other members, then try again.` };
    }
  }

  // The plan is the person's (0076). Paid subscriptions aren't cancelled silently: deleting the account
  // ends them, so say so in the record. The billing account itself is kept (without an owner) as the record.
  const { data: account } = await service.from("billing_accounts").select("id, paid_plan").eq("owner_id", user.id).maybeSingle();
  // Stop auto-renew first: once the person is gone, nothing could stop Dodo charging them.
  if (account && !(await stopAccountAutoRenew(service, account.id as string))) {
    return { ok: false, error: "We couldn't turn off your auto-renew, so nothing was deleted. Turn it off in Billing, or contact us." };
  }
  for (const id of soleOrgs) await service.from("orgs").delete().eq("id", id);
  const { error } = await service.auth.admin.deleteUser(user.id);
  if (error) return { ok: false, error: "Couldn't delete the account. Nothing further was changed - contact us." };

  await logAdminAction(user.email, null, "account_deleted_by_user", { workspacesDeleted: soleOrgs.length, hadPaidPlan: Boolean(account?.paid_plan) });
  await sendAccountDeletedEmail(user.email, soleOrgs.length).catch(() => {});
  await supabase.auth.signOut();
  redirect("/?account_deleted=1");
}
