"use server";


import { ADMIN_BASE } from "@/server/staff/admin-path";
import { getStaffUser } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";

export type SearchResult = { group: "Organisations" | "Users" | "Projects" | "Prompts" | "Support"; id: string; title: string; subtitle?: string; href: string };

// Scoped to these groups, not the "Checks"/"Report shares" groups the original spec named:
// checks have no title/name field to match against, so a free-text search
// over them has no natural key. Searching by prompt text (the "Prompts"
// group here) gets a staff member to the same place - the prompt's detail
// leads straight to its checks - without a full-table scan over `checks`,
// which can grow far faster than everything else in this schema. Report share
// tokens are credentials, so they're deliberately not searchable - shares are
// reached through their project's "Report shares" tab.
export async function staffGlobalSearch(query: string): Promise<SearchResult[]> {
  const staffUser = await getStaffUser();
  if (!staffUser) return [];

  // The query is interpolated into PostgREST .or() filter strings below, where a
  // comma or parenthesis would start a new clause. Strip those (and the LIKE
  // wildcards), as the staff list pages do.
  const q = query.replace(/[,()%*\\]/g, " ").trim();
  if (q.length < 2) return [];

  const supabase = createServiceClient();
  const like = `%${q}%`;

  const [{ data: orgs }, { data: projects }, { data: prompts }, { data: contacts }] = await Promise.all([
    supabase.from("orgs").select("id, name, slug").or(`name.ilike.${like},slug.ilike.${like}`).limit(5),
    supabase.from("projects").select("id, org_id, brand_name, domain").ilike("brand_name", like).limit(5),
    supabase.from("prompts").select("id, project_id, text").ilike("text", like).limit(5),
    supabase.from("contact_submissions").select("id, name, email").or(`name.ilike.${like},email.ilike.${like}`).limit(5),
  ]);

  const results: SearchResult[] = [];

  for (const o of orgs ?? []) {
    results.push({ group: "Organisations", id: o.id, title: o.name, subtitle: o.slug, href: `${ADMIN_BASE}/organizations/${o.id}` });
  }
  for (const p of projects ?? []) {
    results.push({ group: "Projects", id: p.id, title: p.brand_name, subtitle: p.domain ?? undefined, href: `${ADMIN_BASE}/product/projects/${p.id}` });
  }
  for (const p of prompts ?? []) {
    results.push({ group: "Prompts", id: p.id, title: p.text, href: `${ADMIN_BASE}/product/projects/${p.project_id}?tab=prompts` });
  }
  for (const c of contacts ?? []) {
    results.push({ group: "Support", id: c.id, title: c.name, subtitle: c.email, href: `${ADMIN_BASE}/support` });
  }

  // Users: Supabase admin has no server-side email filter in the stable
  // listUsers() API, so this scans one page and filters client-side - fine
  // at the current user count, not something to scale past without a
  // dedicated users index/table.
  const { data: userPage } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const needle = q.toLowerCase();
  for (const u of userPage?.users ?? []) {
    if (u.email?.toLowerCase().includes(needle)) {
      results.push({ group: "Users", id: u.id, title: u.email, href: `${ADMIN_BASE}/users/${u.id}` });
      if (results.filter((r) => r.group === "Users").length >= 5) break;
    }
  }

  return results;
}
