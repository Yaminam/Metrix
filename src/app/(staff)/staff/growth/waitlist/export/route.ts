import { NextResponse, type NextRequest } from "next/server";
import { getStaffUser } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";
import { csvLine } from "@/lib/csv";

// CSV of the waitlist (respecting the search and country filters). Staff only:
// anyone else gets a plain 404, exactly like the rest of the admin panel.
export async function GET(request: NextRequest) {
  const staff = await getStaffUser();
  if (!staff) return new NextResponse(null, { status: 404 });

  const q = request.nextUrl.searchParams.get("q")?.trim() || null;
  const country = request.nextUrl.searchParams.get("country") || null;
  const supabase = createServiceClient();

  const lines = ["email,country,joined_at"];
  const PAGE = 1000;
  for (let offset = 0; offset < 100000; offset += PAGE) {
    const { data } = await supabase.rpc("staff_search_waitlist", { p_q: q, p_country: country, p_from: null, p_to: null, p_limit: PAGE, p_offset: offset });
    const rows = (data ?? []) as { email: string; country: string | null; created_at: string }[];
    for (const r of rows) {
      // User-supplied emails: shared formula-safe escaping on every cell.
      lines.push(csvLine([r.email, r.country, r.created_at]));
    }
    if (rows.length < PAGE) break;
  }
  await logAdminAction(staff.email ?? "unknown", null, "waitlist_exported", { rows: lines.length - 1 });
  return new NextResponse(lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="waitlist-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
