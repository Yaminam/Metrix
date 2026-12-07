"use server";

import { userError } from "@/lib/user-error";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { cleanRecipients } from "@/lib/reports/recipients";
import { REPORTS_UPGRADE_MESSAGE, reportsAllowed } from "@/lib/reports/plan-gate";
import { COUNTRY_OPTIONS, TIMEZONE_OPTIONS } from "@/config/countries";
import { normalizePathList, parseBrandUrl } from "@/lib/brand-url";

function normalizeDomain(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}

export async function updateBrandDetails(orgId: string, projectId: string, formData: FormData) {
  const path = `/orgs/${orgId}/projects/${projectId}/settings`;
  const brandName = String(formData.get("brand_name") || "").trim();
  const websiteRaw = String(formData.get("website") || "");
  // Pasting "parent.com/your-brand" keeps the host as the website and adds the page to the brand pages.
  const parsedSite = parseBrandUrl(websiteRaw);
  const website = parsedSite?.host ?? normalizeDomain(websiteRaw);
  const brandPaths = normalizePathList([parsedSite?.path, ...formData.getAll("brand_path").map((v) => String(v))]);
  const country = String(formData.get("country") || "").trim().toUpperCase();
  const timezone = String(formData.get("timezone") || "").trim();
  const aliases = Array.from(
    new Set(
      formData
        .getAll("alias")
        .map((a) => normalizeDomain(String(a)))
        .filter(Boolean),
    ),
  );

  if (!brandName) {
    redirect(`${path}?error=${encodeURIComponent("Brand name can't be empty.")}`);
  }
  if (country && !COUNTRY_OPTIONS.some((c) => c.code === country)) {
    redirect(`${path}?error=${encodeURIComponent("Choose a valid country.")}`);
  }
  if (timezone && !TIMEZONE_OPTIONS.some((t) => t.id === timezone)) {
    redirect(`${path}?error=${encodeURIComponent("Choose a valid timezone.")}`);
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("projects")
    .update({
      brand_name: brandName,
      domain: website || null,
      brand_paths: website ? brandPaths : [],
      ...(country ? { country } : {}),
      ...(timezone ? { timezone } : {}),
    })
    .eq("id", projectId)
    .eq("org_id", orgId);

  if (error) {
    redirect(`${path}?error=${encodeURIComponent(userError(error.message))}`);
  }

  await supabase.from("project_domain_aliases").delete().eq("project_id", projectId);
  if (aliases.length) {
    const { error: aliasError } = await supabase
      .from("project_domain_aliases")
      .insert(aliases.map((domain) => ({ project_id: projectId, domain })));
    if (aliasError) {
      redirect(`${path}?error=${encodeURIComponent(userError(aliasError.message))}`);
    }
  }

  revalidatePath(path);
  redirect(`${path}?success=1`);
}

export async function updateCheckFrequency(orgId: string, projectId: string, formData: FormData) {
  const path = `/orgs/${orgId}/projects/${projectId}/settings`;
  const raw = String(formData.get("check_frequency_hours") || "").trim();

  let hours: number | null = null;
  if (raw) {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      redirect(`${path}?error=${encodeURIComponent("Enter a positive number of hours.")}`);
    }
    hours = Math.round(parsed);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("projects")
    .update({ check_frequency_hours: hours })
    .eq("id", projectId)
    .eq("org_id", orgId);

  if (error) {
    redirect(`${path}?error=${encodeURIComponent(userError(error.message))}`);
  }

  revalidatePath(path);
  redirect(`${path}?success=1`);
}

/** Monthly snapshot email for this brand: on/off and up to 5 recipients. Owners and admins, paid plans (also enforced in 0069). */
export async function updateSnapshotEmail(orgId: string, projectId: string, formData: FormData) {
  const path = `/orgs/${orgId}/projects/${projectId}/settings`;
  const fail = (message: string) => redirect(`${path}?error=${encodeURIComponent(message)}`);
  const enabled = formData.get("snapshot_email_enabled") === "on";
  const recipients = cleanRecipients(String(formData.get("snapshot_recipients") || ""));
  if (!recipients.ok) fail(recipients.error);
  if (enabled && recipients.ok && recipients.value.length === 0) fail("Add at least one recipient to send the monthly report.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ data: member }, { data: org }] = await Promise.all([
    supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle(),
    supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle(),
  ]);
  if (member?.role !== "owner" && member?.role !== "admin") fail("Only workspace owners and admins can change report emails.");
  if (enabled && !reportsAllowed((org?.plan as string) ?? "trial")) fail(REPORTS_UPGRADE_MESSAGE);

  const { data: updated, error } = await supabase
    .from("projects")
    .update({ snapshot_email_enabled: enabled, snapshot_recipients: recipients.ok ? recipients.value : [] })
    .eq("id", projectId)
    .eq("org_id", orgId)
    .select("id")
    .maybeSingle();
  if (error || !updated) fail(userError(error?.message ?? "", "Could not save the report email."));

  revalidatePath(path);
  redirect(`${path}?success=1`);
}
