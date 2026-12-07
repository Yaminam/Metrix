import { NextResponse } from "next/server";
import { createClient } from "@/server/supabase/server";
import { withinRateLimit } from "@/server/security/rate-limit";

// Header-safe slug: ASCII letters and digits only, never empty, never a runaway length.
function exportSlug(name: string | null | undefined): string {
  const slug = (name ?? "").normalize("NFKD").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 40);
  return slug || "export";
}

// The signed-in user's own workspace data as JSON. Everything is read through
// the RLS-scoped client, so it can only ever contain rows that user may see;
// the explicit owner/admin check is an extra gate, not the only one.
export async function GET(_req: Request, props: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await props.params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: membership } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle();
  if (!membership || !["owner", "admin"].includes(membership.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  if (!(await withinRateLimit(`export:${user.id}`, 5, 3600))) return NextResponse.json({ error: "Too many exports. Try again later." }, { status: 429 });

  const CAP = 50_000;
  const [{ data: org }, { data: projects }] = await Promise.all([
    supabase.from("orgs").select("id, name, plan, created_at").eq("id", orgId).maybeSingle(),
    supabase.from("projects").select("*").eq("org_id", orgId),
  ]);
  const projectIds = (projects ?? []).map((p) => p.id);
  const inChunks = async <T,>(ids: string[], run: (c: string[]) => PromiseLike<{ data: T[] | null }>) => {
    const out: T[] = [];
    for (let i = 0; i < ids.length && out.length < CAP; i += 100) out.push(...((await run(ids.slice(i, i + 100))).data ?? []));
    return out;
  };

  const [prompts, competitors, engines, shares, brandRows, topics, runs] = await Promise.all([
    inChunks(projectIds, (c) => supabase.from("prompts").select("*").in("project_id", c)),
    inChunks(projectIds, (c) => supabase.from("competitors").select("*").in("project_id", c)),
    inChunks(projectIds, (c) => supabase.from("project_engines").select("*").in("project_id", c)),
    // Tokens are credentials: export the link's existence and status, never the secret.
    inChunks(projectIds, (c) => supabase.from("report_shares").select("id, project_id, window_days, created_at, expires_at, revoked_at").in("project_id", c)),
    // The current data model: every brand the assistants named, topics, and each run.
    inChunks(projectIds, (c) => supabase.from("brands").select("*").in("project_id", c)),
    inChunks(projectIds, (c) => supabase.from("topics").select("*").in("project_id", c)),
    inChunks(projectIds, (c) => supabase.from("runs").select("*").in("project_id", c)),
  ]);
  const promptIds = (prompts as { id: string }[]).map((p) => p.id);
  const checks = await inChunks(promptIds, (c) => supabase.from("checks").select("*").in("prompt_id", c));
  const checkIds = (checks as { id: string }[]).map((c) => c.id);
  const [results, checkSources, checkBrands] = await Promise.all([
    inChunks(checkIds, (c) => supabase.from("check_results").select("*").in("check_id", c)),
    inChunks(checkIds, (c) => supabase.from("check_sources").select("*").in("check_id", c)),
    inChunks(checkIds, (c) => supabase.from("check_brands").select("*").in("check_id", c)),
  ]);
  // Credit movements are the workspace's own account history. RLS decides what this user may read.
  const { data: credits } = await supabase.from("credit_ledger").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(CAP);

  const body = {
    exportedAt: new Date().toISOString(),
    truncated: [checks, results, checkSources, checkBrands, runs].some((r) => r.length >= CAP),
    organisation: org,
    brands: projects,
    prompts,
    competitors,
    enabledEngines: engines,
    checks,
    checkResults: results,
    trackedBrands: brandRows,
    answerBrands: checkBrands,
    answerSources: checkSources,
    topics,
    runs,
    creditLedger: credits ?? [],
    reportShares: shares,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="metrix-${exportSlug(org?.name)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
