import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CSV_MAX_ROWS, type GscQuery } from "@/lib/gsc-csv";

// Storage for uploaded Search Console queries. Uses the service client and must only be
// called after the caller has been authorized for the project.

/** Replaces the stored set for the brand, so removed queries do not linger. */
export async function saveQueries(service: SupabaseClient, projectId: string, queries: GscQuery[], periodDays: number, periodEnd: string): Promise<void> {
  const rows = queries.slice(0, CSV_MAX_ROWS).map((q) => ({
    project_id: projectId,
    query: q.query,
    clicks: q.clicks,
    impressions: q.impressions,
    position: q.position,
    period_days: periodDays,
    period_end: periodEnd,
  }));
  const del = await service.from("gsc_queries").delete().eq("project_id", projectId);
  if (del.error) throw new Error("Could not refresh stored queries");
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await service.from("gsc_queries").insert(rows.slice(i, i + 500));
    if (error) throw new Error("Could not store queries");
  }
}
