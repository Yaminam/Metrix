import type { NextRequest } from "next/server";
import geoip from "geoip-country";
import { clientIpFromHeaders } from "./client-ip";

/**
 * The product is currently available in India only. Visitors elsewhere are
 * sent to the waitlist instead of the sign-in / app routes.
 *
 * Country source, in order:
 *  1. CF-IPCountry, ONLY when TRUST_CF_IPCOUNTRY=1 (the origin is reachable solely
 *     through Cloudflare, which overwrites it). Otherwise any client could send
 *     "CF-IPCountry: IN" and skip the gate, so it is ignored by default.
 *  2. An offline lookup of the visitor IP (geoip-country, MaxMind GeoLite2 data,
 *     attribution: "This product includes GeoLite2 data created by MaxMind").
 *     The IP is read from X-Real-IP, which our own nginx sets and overwrites, so a
 *     visitor cannot choose it. Nothing is stored and no external service is called.
 * Client-supplied country headers such as x-vercel-ip-country are NOT trusted.
 * This gate is a regional launch control, not a security boundary.
 *
 * If neither yields a country (local development, unknown or private IP) we
 * fail OPEN, so a misconfiguration can never lock Indian customers out.
 * GEO_RESTRICTION=off disables the gate; GEO_ALLOWED_COUNTRIES=IN,US widens it.
 */
const allowed = (process.env.GEO_ALLOWED_COUNTRIES ?? "IN")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter(Boolean);

export function visitorCountry(req: Pick<NextRequest, "headers">): string | null {
  const cf = process.env.TRUST_CF_IPCOUNTRY === "1" ? req.headers.get("cf-ipcountry") : null;
  if (cf && /^[A-Za-z]{2}$/.test(cf) && cf.toUpperCase() !== "XX" && cf.toUpperCase() !== "T1") return cf.toUpperCase();

  // Same trust rules as rate limits: X-Real-IP only when TRUST_X_REAL_IP=1, else the proxy-appended hop.
  const ip = clientIpFromHeaders(req.headers);
  if (!ip) return null;
  try {
    return geoip.lookup(ip)?.country ?? null;
  } catch {
    return null;
  }
}

export function isGeoRestricted(req: Pick<NextRequest, "headers">): boolean {
  if (process.env.GEO_RESTRICTION === "off") return false;
  const c = visitorCountry(req);
  return c !== null && !allowed.includes(c);
}

/** Routes that make up the product itself. Marketing and legal pages stay open everywhere. */
export const GEO_GATED = ["/login", "/signup", "/forgot-password", "/dashboard", "/orgs"];
