"use server";


import { ADMIN_BASE } from "@/server/staff/admin-path";
import { revalidatePath } from "next/cache";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { PROMPT_TEMPLATE_CATEGORIES } from "@/lib/prompts/templates";

type Result = { ok: true } | { ok: false; error: string };

function validate(category: string, text: string): string | null {
  if (!(PROMPT_TEMPLATE_CATEGORIES as readonly string[]).includes(category)) return "Pick one of the listed topics.";
  const t = text.trim();
  if (t.length < 8 || t.length > 300) return "Text must be 8 to 300 characters.";
  if ((t.match(/\{category\}/g) ?? []).length > 1) return "Use {category} at most once.";
  return null;
}

function done(): Result {
  revalidatePath(`${ADMIN_BASE}/product/prompt-templates`);
  return { ok: true };
}

export async function saveTemplate(id: string | null, category: string, text: string): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const problem = validate(category, text);
  if (problem) return { ok: false, error: problem };
  const service = createServiceClient();
  const clean = text.trim();
  if (id) {
    const { error } = await service.from("prompt_templates").update({ category, text: clean, updated_by: auth.email, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return { ok: false, error: "Couldn't save." };
    await logAdminAction(auth.email, null, "prompt_template_updated", { id });
  } else {
    const newId = `tpl-${Date.now().toString(36)}`;
    const { data: last } = await service.from("prompt_templates").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
    const { error } = await service.from("prompt_templates").insert({ id: newId, category, text: clean, sort: (last?.sort ?? 0) + 1, updated_by: auth.email });
    if (error) return { ok: false, error: "Couldn't add." };
    await logAdminAction(auth.email, null, "prompt_template_created", { id: newId });
  }
  return done();
}

export async function setTemplateActive(id: string, active: boolean): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const { error } = await createServiceClient().from("prompt_templates").update({ active, updated_by: auth.email, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: "Couldn't update." };
  await logAdminAction(auth.email, null, active ? "prompt_template_enabled" : "prompt_template_disabled", { id });
  return done();
}

export async function deleteTemplate(id: string): Promise<Result> {
  const auth = await authorizeStaff("content.write");
  if (!auth.ok) return auth;
  const { error } = await createServiceClient().from("prompt_templates").delete().eq("id", id);
  if (error) return { ok: false, error: "Couldn't delete." };
  await logAdminAction(auth.email, null, "prompt_template_deleted", { id });
  return done();
}
