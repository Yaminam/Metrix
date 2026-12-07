"use server";

import { revalidatePath } from "next/cache";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { compactName } from "@/lib/analysis/brands";
import { FLAG_BLOCKS_PUBLISH_AT, flaggedNames, successfulAnswerIds } from "@/server/brand-index/data";
import { questionsNamingBrands } from "@/lib/brand-index/questions";
import { scoreNicheMonth } from "@/server/brand-index/runner";
import { setProjectIndex } from "@/lib/brand-index/link";
import { QUESTIONS_PER_NICHE } from "@/lib/brand-index/model";

type Result = { ok: true; id?: string } | { ok: false; error: string };

const BASE = `${ADMIN_BASE}/product/brand-index`;
const MARKETS = ["IN", "US", "GB", "Global"];

function done(nicheId?: string, id?: string): Result {
  revalidatePath(BASE);
  if (nicheId) revalidatePath(`${BASE}/${nicheId}`);
  return { ok: true, id };
}

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);

export async function addNiche(input: { sector: string; industry: string; name: string; market: string }): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const sector = clean(input.sector, 60);
  const industry = clean(input.industry, 60);
  const name = clean(input.name, 80);
  const market = MARKETS.includes(input.market) ? input.market : "";
  if (!sector || !industry || name.length < 2 || !market) return { ok: false, error: "Fill in every field." };
  const id = `${slug(name)}-${market.toLowerCase()}`;
  const { error } = await createServiceClient().from("index_niches").insert({ id, sector, industry, name, market, created_by: auth.email });
  if (error) return { ok: false, error: error.code === "23505" ? "That niche already exists for this market." : "Couldn't add the niche." };
  await logAdminAction(auth.email, null, "brand_index_niche_created", { id });
  return done(undefined, id);
}

/** Saves the full question set as the next version and makes it the one runs use. */
export async function saveQuestionSet(nicheId: string, texts: string[]): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const questions = [...new Set(texts.map((t) => clean(t, 300)).filter((t) => t.length >= 8))];
  if (questions.length !== QUESTIONS_PER_NICHE) return { ok: false, error: `A set needs exactly ${QUESTIONS_PER_NICHE} different questions (8 to 300 characters).` };

  const db = createServiceClient();
  const [{ data: niche }, { data: brands }] = await Promise.all([
    db.from("index_niches").select("question_version, status").eq("id", nicheId).maybeSingle(),
    db.from("index_brands").select("name, aliases").eq("niche_id", nicheId).eq("active", true),
  ]);
  if (!niche) return { ok: false, error: "Niche not found." };
  const naming = questionsNamingBrands(questions, (brands ?? []).map((b) => ({ name: b.name, aliases: b.aliases ?? [] })));
  if (naming.length) {
    const list = naming.slice(0, 3).map((p) => `#${questions.indexOf(p.question) + 1} names ${p.brand}`).join(", ");
    return { ok: false, error: `Questions can't name a brand: ${list}${naming.length > 3 ? ` and ${naming.length - 3} more` : ""}.` };
  }
  const version = niche.question_version + 1;
  const { error } = await db.from("index_questions").insert(questions.map((text, sort) => ({ niche_id: nicheId, version, text, sort, approved: true })));
  if (error) return { ok: false, error: "Couldn't save the questions." };
  const status = niche.status === "needs_questions" ? "ready" : niche.status;
  await db.from("index_niches").update({ question_version: version, status, updated_at: new Date().toISOString() }).eq("id", nicheId);
  await logAdminAction(auth.email, null, "brand_index_questions_saved", { nicheId, version });
  return done(nicheId);
}

export async function addBrand(nicheId: string, name: string, aliases: string[]): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const n = clean(name, 80);
  if (!n) return { ok: false, error: "Enter a brand name." };
  const db = createServiceClient();
  const brandId = await insertOrReviveBrand(db, nicheId, n, aliases.map((a) => clean(a, 80)).filter(Boolean));
  if (!brandId) return { ok: false, error: "Couldn't add the brand." };
  await logAdminAction(auth.email, null, "brand_index_brand_added", { nicheId, name: n });
  return done(nicheId);
}

/** Removed brands are hidden, not deleted, so past months keep their names. */
export async function removeBrand(nicheId: string, brandId: string): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const { error } = await createServiceClient().from("index_brands").update({ active: false }).eq("id", brandId).eq("niche_id", nicheId);
  if (error) return { ok: false, error: "Couldn't remove the brand." };
  await logAdminAction(auth.email, null, "brand_index_brand_removed", { nicheId, brandId });
  return done(nicheId);
}

async function insertOrReviveBrand(db: ReturnType<typeof createServiceClient>, nicheId: string, name: string, aliases: string[]): Promise<string | null> {
  const { data: existing } = await db.from("index_brands").select("id, name, aliases").eq("niche_id", nicheId);
  const hit = (existing ?? []).find((b) => compactName(b.name) === compactName(name));
  if (hit) {
    const merged = [...new Set([...(hit.aliases ?? []), ...aliases])];
    const { error } = await db.from("index_brands").update({ active: true, aliases: merged }).eq("id", hit.id);
    return error ? null : hit.id;
  }
  const { data, error } = await db.from("index_brands").insert({ niche_id: nicheId, name, aliases }).select("id").single();
  return error ? null : data.id;
}

/** Adds names to (or, with `remove`, takes them off) the niche's "Not a brand" list, compared by compactName. */
async function updateIgnored(db: ReturnType<typeof createServiceClient>, nicheId: string, names: string[], remove = false): Promise<boolean> {
  const { data: niche } = await db.from("index_niches").select("ignored_names").eq("id", nicheId).maybeSingle();
  if (!niche) return false;
  const keys = new Set(names.map(compactName));
  const current: string[] = niche.ignored_names ?? [];
  const kept = current.filter((n) => !keys.has(compactName(n)));
  const next = remove ? kept : [...kept, ...names].sort((a, b) => a.localeCompare(b));
  const { error } = await db.from("index_niches").update({ ignored_names: next, updated_at: new Date().toISOString() }).eq("id", nicheId);
  return !error;
}

/**
 * "Not a brand" for one or more flagged names. They go on the niche's ignore list, so they stop being flagged
 * now and are never flagged or ranked in later runs. Undo with unignoreName.
 */
export async function ignoreNames(nicheId: string, rawNames: string[]): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const names = [...new Set(rawNames.map((n) => clean(n, 120)).filter(Boolean))].slice(0, 500);
  if (!names.length) return { ok: false, error: "Missing name." };
  if (!(await updateIgnored(createServiceClient(), nicheId, names))) return { ok: false, error: "Couldn't save." };
  await logAdminAction(auth.email, null, "brand_index_names_ignored", { nicheId, names });
  return done(nicheId);
}

export async function unignoreName(nicheId: string, rawName: string): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const name = clean(rawName, 120);
  if (!name || !(await updateIgnored(createServiceClient(), nicheId, [name], true))) return { ok: false, error: "Couldn't save." };
  await logAdminAction(auth.email, null, "brand_index_name_unignored", { nicheId, name });
  return done(nicheId);
}

/**
 * Makes a flagged name a new brand or another name for a listed brand in the month under review. Updates that
 * month's mentions and re-scores it, so the ranking table reflects the decision.
 */
export async function resolveFlagged(nicheId: string, month: string, rawName: string, decision: { kind: "brand" } | { kind: "alias"; brandId: string }): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const name = clean(rawName, 120);
  if (!name) return { ok: false, error: "Missing name." };
  const db = createServiceClient();

  const { data: m } = await db.from("index_months").select("status").eq("niche_id", nicheId).eq("month", month).maybeSingle();
  if (m?.status !== "in_review") return { ok: false, error: "Only a month in review can be changed." };

  let brandId: string | null = null;
  if (decision.kind === "brand") brandId = await insertOrReviveBrand(db, nicheId, name, []);
  if (decision.kind === "alias") {
    const { data: brand } = await db.from("index_brands").select("id, aliases").eq("id", decision.brandId).eq("niche_id", nicheId).maybeSingle();
    if (brand) {
      await db.from("index_brands").update({ aliases: [...new Set([...(brand.aliases ?? []), name])] }).eq("id", brand.id);
      brandId = brand.id;
    }
  }
  if (!brandId) return { ok: false, error: "Couldn't save the brand." };
  await updateIgnored(db, nicheId, [name], true);

  // Every unmatched mention of this name (any casing) in the month's answers.
  const { data: runs } = await db.from("index_runs").select("id").eq("niche_id", nicheId).eq("month", month);
  const answerIds = await successfulAnswerIds(db, (runs ?? []).map((r) => r.id));
  const key = name.toLowerCase();
  for (let i = 0; i < answerIds.length; i += 200) {
    const chunk = answerIds.slice(i, i + 200);
    const { data: mentions } = await db.from("index_mentions").select("id, answer_id, raw_name").in("answer_id", chunk).is("brand_id", null);
    const matching = (mentions ?? []).filter((x) => x.raw_name.trim().toLowerCase() === key);
    if (!matching.length) continue;
    // An answer that already names this brand keeps its existing mention; the duplicate is dismissed.
    const { data: already } = await db.from("index_mentions").select("answer_id").in("answer_id", chunk).eq("brand_id", brandId);
    const has = new Set((already ?? []).map((x) => x.answer_id));
    const dupes = matching.filter((x) => has.has(x.answer_id)).map((x) => x.id);
    const fresh = matching.filter((x) => !has.has(x.answer_id)).map((x) => x.id);
    if (dupes.length) await db.from("index_mentions").update({ dismissed: true }).in("id", dupes);
    if (fresh.length) await db.from("index_mentions").update({ brand_id: brandId }).in("id", fresh);
  }

  await scoreNicheMonth(db, nicheId, month);
  await logAdminAction(auth.email, null, "brand_index_name_resolved", { nicheId, month, name, decision: decision.kind });
  return done(nicheId);
}

export async function publishMonth(nicheId: string, month: string): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const db = createServiceClient();
  const { data: m } = await db.from("index_months").select("status").eq("niche_id", nicheId).eq("month", month).maybeSingle();
  if (!m) return { ok: false, error: "Nothing to publish." };
  if (m.status === "published") return { ok: false, error: "Already published." };

  const [{ data: runs }, { data: niche }] = await Promise.all([
    db.from("index_runs").select("id").eq("niche_id", nicheId).eq("month", month),
    db.from("index_niches").select("ignored_names").eq("id", nicheId).maybeSingle(),
  ]);
  const flagged = await flaggedNames(db, await successfulAnswerIds(db, (runs ?? []).map((r) => r.id)), niche?.ignored_names ?? []);
  const blocking = flagged.filter((f) => f.seen >= FLAG_BLOCKS_PUBLISH_AT).length;
  if (blocking) return { ok: false, error: `Decide the ${blocking} name${blocking === 1 ? "" : "s"} seen in ${FLAG_BLOCKS_PUBLISH_AT}+ answers first.` };

  const now = new Date().toISOString();
  const { error } = await db.from("index_months").update({ status: "published", published_at: now, published_by: auth.email }).eq("niche_id", nicheId).eq("month", month);
  if (error) return { ok: false, error: "Couldn't publish." };
  await db.from("index_niches").update({ status: "published", updated_at: now }).eq("id", nicheId);
  await logAdminAction(auth.email, null, "brand_index_month_published", { nicheId, month });
  return done(nicheId);
}

/** Links a customer's brand to a niche (null unlinks) and to its row on the brand list ("auto" matches it). */
export async function linkProject(projectId: string, nicheId: string | null, brandId: string | null | "auto"): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const db = createServiceClient();
  const { data: before } = await db.from("projects").select("index_niche_id").eq("id", projectId).maybeSingle();
  const res = await setProjectIndex(db, projectId, nicheId, brandId);
  if (!res.ok) return res;
  await logAdminAction(auth.email, null, "brand_index_project_linked", { projectId, nicheId, brandId: res.brandId });
  revalidatePath(`${ADMIN_BASE}/product/projects/${projectId}`);
  if (before?.index_niche_id && before.index_niche_id !== nicheId) revalidatePath(`${BASE}/${before.index_niche_id}`);
  return done(nicheId ?? undefined, res.brandId ?? undefined);
}

/** Closes a customer's request for an industry, optionally linking their brand to the niche that now covers it. */
export async function resolveRequest(requestId: string, nicheId: string | null): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const db = createServiceClient();
  const { data: request } = await db.from("index_niche_requests").select("project_id").eq("id", requestId).maybeSingle();
  if (!request) return { ok: false, error: "Request not found." };
  if (nicheId) {
    const res = await setProjectIndex(db, request.project_id, nicheId, "auto");
    if (!res.ok) return res;
  }
  await db.from("index_niche_requests").delete().eq("id", requestId);
  await logAdminAction(auth.email, null, "brand_index_request_resolved", { requestId, nicheId });
  return done(nicheId ?? undefined);
}
