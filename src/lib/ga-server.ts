import "server-only";
import { cookies } from "next/headers";

// Server-side GA4 (Measurement Protocol). Billing events happen when the customer is not on the site
// (renewals, failed cards, cancellations), so the browser cannot report them.
//
// Privacy: an event is only sent when the visitor accepted analytics cookies, because the GA client id
// comes from their `_ga` cookie, copied into the Dodo checkout metadata at checkout time. No consent means no
// client id means nothing is sent. The same facts are always in our own database (dodo_payments).
//
// Needs GA_API_SECRET (GA4 Admin > Data streams > Measurement Protocol API secrets). Without it every call is a no-op.

const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid", "ref", "lp"] as const;
const clean = (v: unknown, max = 80) => (typeof v === "string" ? v.replace(/[^\w\-.:/%@+ ]/g, "").slice(0, max) : "");

export type GaWho = { cid: string; sid?: string; userId?: string };

/**
 * What to copy into the Dodo checkout metadata so later webhook events can be attributed:
 * the GA client id, the session id and the first-touch campaign. Empty when the visitor did not consent.
 */
export async function gaCheckoutMetadata(): Promise<Record<string, string>> {
  try {
    const jar = await cookies();
    const cid = /^GA\d\.\d\.(\d{4,12}\.\d{8,11})$/.exec(jar.get("_ga")?.value ?? "")?.[1];
    if (!cid) return {};
    const out: Record<string, string> = { ga_cid: cid };
    const mid = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    const sessionCookie = mid ? (jar.get(`_ga_${mid.replace(/^G-/, "")}`)?.value ?? "") : "";
    const sid = /\.s(\d{8,11})\$/.exec(sessionCookie)?.[1] ?? /^GS1\.\d\.(\d{8,11})\./.exec(sessionCookie)?.[1];
    if (sid) out.ga_sid = sid;
    try {
      // One key, not one per field: a provider may cap how many metadata keys a checkout can carry.
      const attr = JSON.parse(decodeURIComponent(jar.get("hl_attr")?.value ?? "")) as Record<string, unknown>;
      const packed = new URLSearchParams();
      for (const k of ATTR_KEYS) {
        const v = clean(attr[k]);
        if (v) packed.set(k, v);
      }
      const at = packed.toString().slice(0, 300);
      if (at) out.at = at;
    } catch {
      /* no or unreadable attribution cookie */
    }
    return out;
  } catch {
    return {};
  }
}

/** The GA identity stored on a Dodo object's metadata by gaCheckoutMetadata, or null. */
export function gaWhoFrom(...metadata: (Record<string, unknown> | null | undefined)[]): GaWho | null {
  const pick = (k: string) => {
    for (const m of metadata) {
      const v = m?.[k];
      if (typeof v === "string" && v) return v;
    }
    return undefined;
  };
  const cid = pick("ga_cid");
  if (!cid || !/^\d{4,12}\.\d{8,11}$/.test(cid)) return null;
  const sid = pick("ga_sid");
  const userId = pick("user_id");
  return { cid, sid: sid && /^\d{8,11}$/.test(sid) ? sid : undefined, userId: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : undefined };
}

/** Campaign fields saved in the checkout metadata, as GA event params (so a purchase carries its source). */
export function gaAttributionParams(...metadata: (Record<string, unknown> | null | undefined)[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of metadata) {
    const at = m?.at;
    if (typeof at !== "string" || !at) continue;
    const q = new URLSearchParams(at);
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) {
      const v = q.get(k);
      if (v && !out[k.replace("utm_", "campaign_")]) out[k.replace("utm_", "campaign_")] = v.slice(0, 80);
    }
    if (Object.keys(out).length) break;
  }
  return out;
}

export function gaServerConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID && process.env.GA_API_SECRET);
}

/** Fire-and-forget: never throws, never blocks a webhook on Google being slow. Returns whether Google accepted it. */
export async function sendGaEvent(who: GaWho, name: string, params: Record<string, unknown> = {}): Promise<boolean> {
  const mid = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const secret = process.env.GA_API_SECRET;
  if (!mid || !secret) return false;
  try {
    const debug = process.env.GA_MP_DEBUG === "1";
    const url = `https://www.google-analytics.com/${debug ? "debug/" : ""}mp/collect?measurement_id=${encodeURIComponent(mid)}&api_secret=${encodeURIComponent(secret)}`;
    const res = await fetch(url, {
      method: "POST",
      body: JSON.stringify({
        client_id: who.cid,
        ...(who.userId ? { user_id: who.userId } : {}),
        events: [{ name, params: { ...(who.sid ? { session_id: who.sid } : {}), engagement_time_msec: 1, ...params } }],
      }),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (debug) console.info("[ga-mp]", name, res.status, (await res.text()).slice(0, 400));
    return res.ok;
  } catch (e) {
    console.warn("[ga-mp] send failed:", name, e instanceof Error ? e.message : e);
    return false;
  }
}
