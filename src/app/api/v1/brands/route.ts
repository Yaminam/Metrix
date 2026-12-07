// Read-only public API. Auth: "Authorization: Bearer vos_...". See docs/api.md.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { apiRoute } from "@/server/public-api/handler";
import { listBrands } from "@/server/public-api/data";

export function GET(request: Request) {
  return apiRoute(request, (ctx) => listBrands(ctx));
}
