import { createHmac, timingSafeEqual } from "node:crypto";

// Dodo signs webhooks with the Standard Webhooks scheme (https://www.standardwebhooks.com):
//   signed content = `${webhook-id}.${webhook-timestamp}.${raw body}`
//   signature      = base64(HMAC-SHA256(key, signed content)), key = base64-decoded secret after "whsec_"
//   header         = space-separated "v1,<signature>" entries (several during secret rotation)

/** Webhooks older or newer than this are refused, so a captured request cannot be replayed later. */
export const TOLERANCE_SECONDS = 5 * 60;

export type WebhookHeaders = { id: string | null; timestamp: string | null; signature: string | null };

function secretKey(secret: string): Buffer {
  return Buffer.from(secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret, "base64");
}

/** Fails closed: a missing secret, header or stale timestamp is "not verified". */
export function verifyDodoWebhook(rawBody: string, headers: WebhookHeaders, secret: string | undefined, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!secret || !headers.id || !headers.timestamp || !headers.signature) return false;
  const ts = Number(headers.timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) return false;

  const expected = createHmac("sha256", secretKey(secret)).update(`${headers.id}.${headers.timestamp}.${rawBody}`).digest();
  for (const part of headers.signature.split(" ")) {
    const [version, sig] = part.split(",", 2);
    if (version !== "v1" || !sig) continue;
    const given = Buffer.from(sig, "base64");
    if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
  }
  return false;
}

/** Signs like Dodo does. Used by tests. */
export function signDodoWebhook(rawBody: string, id: string, timestamp: number, secret: string): string {
  return `v1,${createHmac("sha256", secretKey(secret)).update(`${id}.${timestamp}.${rawBody}`).digest("base64")}`;
}
