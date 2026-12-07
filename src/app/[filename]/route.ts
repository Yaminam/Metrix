import { NextResponse } from "next/server";

// IndexNow's verification protocol requires the key to be served as plain
// text at https://<host>/<key>.txt — a dynamic single-segment route is the
// standard way to do that in Next.js without knowing the key at file-naming
// time. Next matches literal routes (/blog, /contact, …) before falling
// back to this, so it never shadows a real page — it only catches segments
// nothing else claims.
export async function GET(_request: Request, props: { params: Promise<{ filename: string }> }) {
  const { filename } = await props.params;
  const key = process.env.INDEXNOW_KEY;

  if (key && filename === `${key}.txt`) {
    return new NextResponse(key, { headers: { "Content-Type": "text/plain" } });
  }

  return new NextResponse("Not found", { status: 404 });
}
