import { clientIpFromHeaders } from "@/server/security/client-ip";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "@/server/supabase/service";
import { visitorCountry } from "@/server/security/geo";

// Cookieless page-view counter. Stores no IP, cookie or visitor id (see
// migration 0041). Only public marketing paths are ever recorded.
const TRACKABLE = /^\/($|blog|product|platforms|about|privacy|security|contact|legal|terms|dpa|dpdp|ai-transparency|soc2-readiness|waitlist|login$|signup$)/;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python|node-fetch|axios|go-http/i;
const EVENTS = new Set(["pageview", "cta_click", "signup_start"]);

// Per-instance, in-memory throttle keyed by IP. Never persisted, so the IP
// stays out of the database. It only blunts a flood; it is not a security control.
const hits = new Map<string, { n: number; t: number }>();
function throttled(key: string) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.t > 60_000) {
    hits.set(key, { n: 1, t: now });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  h.n += 1;
  return h.n > 60;
}

function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet/i.test(ua)) return "tablet";
  if (/mobi|iphone|android/i.test(ua)) return "mobile";
  return "desktop";
}

export async function POST(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return new NextResponse(null, { status: 204 });
  const ip = clientIpFromHeaders(req.headers) ?? "unknown";
  if (throttled(ip)) return new NextResponse(null, { status: 204 });

  let body: { event?: string; path?: string; referrer?: string; label?: string };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const event = String(body.event ?? "");
  const path = String(body.path ?? "").split("?")[0].split("#")[0].slice(0, 200);
  if (!EVENTS.has(event) || !path.startsWith("/") || !TRACKABLE.test(path)) return new NextResponse(null, { status: 204 });

  let referrerHost: string | null = null;
  try {
    const host = new URL(String(body.referrer ?? "")).hostname.replace(/^www\./, "");
    if (host && host !== req.nextUrl.hostname.replace(/^www\./, "")) referrerHost = host.slice(0, 100);
  } catch {
    /* no or invalid referrer = direct */
  }

  const { error } = await createServiceClient().from("page_events").insert({
    event,
    path,
    referrer_host: referrerHost,
    country: visitorCountry({ headers: req.headers }),
    device: deviceOf(ua),
    label: body.label ? String(body.label).slice(0, 80) : null,
  });
  if (error) console.error("collect insert failed:", error.message);
  return new NextResponse(null, { status: 204 });
}
