// Read-only public API. Auth: "Authorization: Bearer vos_...". See docs/api.md.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { ApiError, apiRoute, brandFor } from "@/server/public-api/handler";
import { brandRuns } from "@/server/public-api/data";

export function GET(request: Request, { params }: { params: Promise<{ brandId: string }> }) {
  return apiRoute(request, async (ctx) => {
    const brand = await brandFor(ctx, (await params).brandId);
    const limit = Number(ctx.url.searchParams.get("limit") ?? 20);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ApiError(400, "limit must be between 1 and 100.");
    return brandRuns(ctx, brand.id, limit);
  });
}
