import { NextResponse } from "next/server";

// Fixed key-file location for IndexNow (sent as `keyLocation` in each ping), so the
// verification file does not depend on the key being part of the URL.
export const dynamic = "force-dynamic";

export function GET() {
  const key = process.env.INDEXNOW_KEY?.trim();
  if (!key) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(key, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
