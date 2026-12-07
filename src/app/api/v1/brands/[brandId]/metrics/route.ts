// Read-only public API. Auth: "Authorization: Bearer vos_...". See docs/api.md.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { apiRoute, brandFor, windowDays } from "@/server/public-api/handler";
import { brandMetrics } from "@/server/public-api/data";

export function GET(request: Request, { params }: { params: Promise<{ brandId: string }> }) {
  return apiRoute(request, async (ctx) => brandMetrics(ctx, await brandFor(ctx, (await params).brandId), windowDays(ctx.url)));
}
