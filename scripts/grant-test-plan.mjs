// One-off staff utility: put a user's billing account on the Advanced plan (all engines) for testing,
// and switch on every active engine for the brands in the workspaces it pays for.
// Run: node --env-file=.env.local scripts/grant-test-plan.mjs someone@example.com [months]
import { createClient } from "@supabase/supabase-js";

const email = (process.argv[2] ?? "").trim().toLowerCase();
const months = Number(process.argv[3] ?? 12);
if (!email) throw new Error("Usage: node --env-file=.env.local scripts/grant-test-plan.mjs <email> [months]");

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function findUser() {
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit || data.users.length < 1000) return hit;
  }
}

const user = await findUser();
if (!user) throw new Error(`No account for ${email}. Ask them to sign up first.`);

// The plan belongs to the person's billing account (0076): grant it once, and every workspace they pay
// for (now or later) gets it. Works with no workspace at all.
const { data: accountId, error: aErr } = await db.rpc("billing_ensure_account", { p_user: user.id });
if (aErr || !accountId) throw new Error(`Couldn't find or create the billing account: ${aErr?.message}`);

const today = new Date().toISOString().slice(0, 10);
const { data: applied, error } = await db.rpc("subscription_apply_term", {
  p_org: accountId, p_plan: "advanced", p_cycle: months > 12 ? "monthly" : "annual", p_months: months,
  p_source: "manual", p_ref: null, p_from: today, p_replace: true,
});
if (error || applied?.result !== "applied") throw new Error(`Plan grant failed: ${error?.message ?? JSON.stringify(applied)}`);
await db.from("billing_accounts").update({ billing_notes: `Test access granted ${today}` }).eq("id", accountId);
console.log(`✔ ${email}: advanced for ${months} months, paid through ${applied.paid_through}`);

const { data: engines } = await db.from("engines").select("id").eq("is_active", true);
const { data: orgs } = await db.from("orgs").select("id, name").eq("billing_account_id", accountId);
for (const o of orgs ?? []) {
  const { data: projects } = await db.from("projects").select("id").eq("org_id", o.id);
  for (const p of projects ?? []) {
    const rows = (engines ?? []).map((e) => ({ project_id: p.id, engine_id: e.id }));
    const { error: eErr } = await db.from("project_engines").upsert(rows, { onConflict: "project_id,engine_id", ignoreDuplicates: true });
    if (eErr) throw eErr;
  }
  console.log(`  ${o.name}: ${projects?.length ?? 0} brand(s) on all ${engines?.length ?? 0} engines`);
}
