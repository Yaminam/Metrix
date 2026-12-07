"use server";

import { redirect } from "next/navigation";
import { ADMIN_LOGIN_PATH, ADMIN_SETUP_PATH } from "@/server/staff/admin-path";
import { hashAdminPassword } from "@/server/staff/admin-auth";
import { logAdminAction } from "@/server/staff/admin-audit";
import { accountForSetupToken, hashSetupToken, MIN_PASSWORD_LENGTH } from "@/server/staff/staff-accounts";
import { createServiceClient } from "@/server/supabase/service";
import { clientIp, withinRateLimit } from "@/server/security/rate-limit";

export async function completeStaffSetup(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const back = (error: string) => redirect(`${ADMIN_SETUP_PATH}?token=${encodeURIComponent(token)}&error=${error}`);

  const ip = await clientIp();
  if (!(await withinRateLimit(`cp-setup:ip:${ip}`, 10, 900))) back("rate_limit");

  const account = await accountForSetupToken(token);
  if (!account) redirect(`${ADMIN_SETUP_PATH}?error=invalid`);
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 200) back("length");
  if (password !== confirm) back("mismatch");

  const { salt, hash } = hashAdminPassword(password);
  // Consumes the link in the same statement that sets the password, so a link works once.
  const { data, error } = await createServiceClient()
    .from("staff_accounts")
    .update({ password_salt: salt, password_hash: hash, setup_token_hash: null, setup_expires_at: null, updated_at: new Date().toISOString() })
    .eq("id", account.id)
    .eq("setup_token_hash", hashSetupToken(token))
    .gt("setup_expires_at", new Date().toISOString())
    .select("id");
  if (error || !data?.length) redirect(`${ADMIN_SETUP_PATH}?error=invalid`);

  await logAdminAction(account.login_id, null, "staff_password_set", { login_id: account.login_id, role: account.role });
  redirect(`${ADMIN_LOGIN_PATH}?notice=setup_done`);
}
