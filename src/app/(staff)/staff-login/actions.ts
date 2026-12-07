"use server";

import { redirect } from "next/navigation";
import { ADMIN_BASE, ADMIN_LOGIN_PATH } from "@/server/staff/admin-path";
import { clearAdminSession, setAdminSession, verifyAdminLogin } from "@/server/staff/admin-auth";
import { dbAdminAccount } from "@/server/staff/staff-accounts";
import { createServiceClient } from "@/server/supabase/service";
import { clientIp, withinRateLimit } from "@/server/security/rate-limit";

export async function adminSignIn(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  // Per-IP and per-id, so neither one address nor one account can be brute-forced.
  const ip = await clientIp();
  if (!(await withinRateLimit(`cp-login:ip:${ip}`, 10, 900)) || !(await withinRateLimit(`cp-login:id:${id.toLowerCase()}`, 5, 900))) {
    redirect(`${ADMIN_LOGIN_PATH}?error=rate_limit`);
  }

  const account = id && password ? await verifyAdminLogin(id, password, dbAdminAccount) : null;
  // One message for every failure (unknown id, wrong password).
  if (!account) redirect(`${ADMIN_LOGIN_PATH}?error=credentials`);
  if (!(await setAdminSession(account))) redirect(`${ADMIN_LOGIN_PATH}?error=unavailable`);

  await createServiceClient().from("staff_accounts").update({ last_sign_in_at: new Date().toISOString() }).eq("login_id", account.id);
  console.info(`[admin-auth] control-panel sign-in: ${account.id} from ${ip}`);
  redirect(ADMIN_BASE);
}

export async function adminSignOut() {
  await clearAdminSession();
  redirect(ADMIN_LOGIN_PATH);
}
