"use server";

import { authorizeProject } from "@/server/reports/authorize";
import { reportsAllowed, REPORTS_UPGRADE_MESSAGE } from "@/lib/reports/plan-gate";
import { withinRateLimit } from "@/server/security/rate-limit";
import {
  buildAnswersCsv,
  buildBrandSummaryCsv,
  buildCitationsCsv,
  buildCompetitorsCsv,
  buildPromptDetailsCsv,
  buildRankingCsv,
  buildSourcesCsv,
  type CsvResult,
} from "@/lib/reports/csv-reports";

const KINDS = ["brand-summary", "prompt-details", "citations", "competitors", "ranking", "sources", "answers"] as const;
type CsvKind = (typeof KINDS)[number];
type CsvResponse = { ok: true; result: CsvResult } | { ok: false; error: string };

export async function generateCsvReport(
  orgId: string,
  projectId: string,
  kind: CsvKind,
  windowDays: number,
): Promise<CsvResponse> {
  const auth = await authorizeProject(orgId, projectId);
  if (!auth.ok) return auth;
  const { supabase, brandName, domain } = auth;
  if (!reportsAllowed(auth.plan)) return { ok: false, error: REPORTS_UPGRADE_MESSAGE };
  if (!(KINDS as readonly string[]).includes(kind)) return { ok: false, error: "Unknown report." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await withinRateLimit(`csv:${user?.id ?? "anon"}`, 60, 3600))) return { ok: false, error: "You've exported a lot this hour. Try again later." };

  const safeWindow = [7, 30, 90].includes(windowDays) ? windowDays : 30;

  try {
    let result: CsvResult;
    if (kind === "brand-summary") result = await buildBrandSummaryCsv(supabase, brandName, projectId, safeWindow);
    else if (kind === "prompt-details") result = await buildPromptDetailsCsv(supabase, brandName, projectId, domain, safeWindow);
    else if (kind === "citations") result = await buildCitationsCsv(supabase, brandName, projectId, domain, safeWindow);
    else if (kind === "ranking") result = await buildRankingCsv(supabase, brandName, projectId, safeWindow);
    else if (kind === "sources") result = await buildSourcesCsv(supabase, brandName, projectId, safeWindow);
    else if (kind === "answers") result = await buildAnswersCsv(supabase, brandName, projectId, safeWindow);
    else result = await buildCompetitorsCsv(supabase, brandName, projectId, domain, safeWindow);

    return { ok: true, result };
  } catch (err) {
    console.error("csv report failed:", err instanceof Error ? err.message : err);
    return { ok: false, error: "Could not generate that CSV." };
  }
}
