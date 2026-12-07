// Creates a control-panel account, or issues a fresh setup link for an existing one, straight in
// the staff_accounts table (migration 0089). For the very first super admin, or to get back in when
// no super admin can sign in. Everyone else is added from Security > Staff access in the panel.
// Run: node --env-file=.env.local scripts/create-staff-account.mjs <id> [role] [--site https://haylow.ai]
//
// role: super_admin (default) | billing | content | support
// An existing account keeps its id, gets the given role and loses its password until the new link is used.
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const siteFlag = args.indexOf("--site");
const site = (siteFlag >= 0 ? args[siteFlag + 1] : process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const [rawId, role = "super_admin"] = args.filter((_, i) => siteFlag < 0 || (i !== siteFlag && i !== siteFlag + 1));
const id = (rawId ?? "").trim().toLowerCase();

if (!/^[a-z0-9._@+-]{3,64}$/.test(id)) {
  throw new Error("Usage: node --env-file=.env.local scripts/create-staff-account.mjs <id> [role] [--site URL]  (id: 3-64 of a-z 0-9 . _ @ + -)");
}
if (!["super_admin", "billing", "content", "support"].includes(role)) throw new Error(`Unknown role "${role}".`);

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const token = randomBytes(32).toString("base64url");
const setup = {
  role,
  password_salt: null,
  password_hash: null,
  setup_token_hash: createHash("sha256").update(token).digest("hex"),
  setup_expires_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
  updated_at: new Date().toISOString(),
};

const { data: existing, error: findErr } = await db.from("staff_accounts").select("id").eq("login_id", id).maybeSingle();
if (findErr) throw new Error(`Couldn't read staff_accounts (has migration 0089 run?): ${findErr.message}`);

const { error } = existing
  ? await db.from("staff_accounts").update(setup).eq("id", existing.id)
  : await db.from("staff_accounts").insert({ ...setup, login_id: id, created_by: "script" });
if (error) throw new Error(`Couldn't save the account: ${error.message}`);

await db.from("admin_audit_log").insert({
  actor_email: "script",
  action: existing ? "staff_password_reset" : "staff_invited",
  detail: { login_id: id, role, via: "scripts/create-staff-account.mjs" },
});

const prefix = `/${(process.env.ADMIN_PATH || process.env.NEXT_PUBLIC_ADMIN_PATH || "staff").replace(/^\/+|\/+$/g, "")}`;
console.log(`${existing ? "Reset" : "Created"} ${id} (${role}).`);
console.log(`Setup link, valid 48 hours, works once:\n${site}${prefix}/setup?token=${token}`);
