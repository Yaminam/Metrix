// Read-only: shows which workspaces an account belongs to and each one's plan.
// Run: node --env-file=.env.local scripts/inspect-account.mjs someone@example.com
import { createClient } from "@supabase/supabase-js";

const email = (process.argv[2] ?? "").trim().toLowerCase();
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
console.log("Database:", new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host);

let user;
for (let page = 1; !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email);
  if (data.users.length < 1000) break;
}
if (!user) throw new Error(`No account for ${email} in this database.`);
console.log("User:", user.id);

const { data: rows } = await db.from("org_members").select("role, orgs(id, name, plan, paid_plan, paid_through)").eq("user_id", user.id);
if (!rows?.length) console.log("Member of no workspace.");
for (const r of rows ?? []) console.log(`- ${r.orgs?.name} (${r.orgs?.id}) role=${r.role} plan=${r.orgs?.plan} paid_plan=${r.orgs?.paid_plan} through=${r.orgs?.paid_through}`);
