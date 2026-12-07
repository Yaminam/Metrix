"use server";

import { revalidatePath } from "next/cache";
import { requireProjectAccess } from "@/server/auth/action-guards";
import { withinRateLimit } from "@/server/security/rate-limit";
import { BOT_PROTECTION_MESSAGE, runReadinessCheck } from "@/server/readiness/check";
import { collectDomains, RECHECKS_PER_HOUR } from "@/server/readiness/project";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";

export type RecheckResult = { ok: true; checked: number } | { ok: false; error: string };

/**
 * Re-runs the readiness check for this brand's own domains. The client sends only ids:
 * the domains come from the brand's stored settings, never from the request, so this
 * cannot be used to point our fetcher at an arbitrary site.
 */
export async function recheckReadiness(orgId: string, projectId: string): Promise<RecheckResult> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return access;

  if (!(await withinRateLimit(`readiness:${access.userId}`, RECHECKS_PER_HOUR, 3600))) {
    return { ok: false, error: "You have re-checked a lot in the last hour. Please try again a little later." };
  }

  const [{ data: project }, { data: aliases }] = await Promise.all([
    supabase.from("projects").select("domain").eq("id", projectId).maybeSingle(),
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
  ]);
  const domains = collectDomains(project?.domain, (aliases ?? []).map((a) => a.domain as string));
  if (!domains.length) return { ok: false, error: "Add your website domain in Brand settings first." };

  const results = await Promise.all(
    domains.map(async (domain) => {
      try {
        const r = await runReadinessCheck(domain);
        return r.ok ? r.report : null;
      } catch {
        return null;
      }
    }),
  );
  const reports = results.filter((r): r is NonNullable<typeof r> => r !== null);
  if (!reports.length) return { ok: false, error: "We could not check your site right now. Please try again in a moment." };

  // A bot-protection challenge says nothing about the site, so it is never stored as a score.
  const storable = reports.filter((r) => !r.blocked);
  if (!storable.length) return { ok: false, error: BOT_PROTECTION_MESSAGE };

  const service = createServiceClient();
  const { error } = await service.from("readiness_checks").insert(
    storable.map((r) => ({ project_id: projectId, domain: r.domain, score: r.score, grade: r.grade, report: r })),
  );
  if (error) {
    console.error("readiness insert failed:", error.message);
    return { ok: false, error: "Something went wrong saving the result. Please try again." };
  }

  revalidatePath(`/orgs/${orgId}/projects/${projectId}/readiness`);
  return { ok: true, checked: storable.length };
}
