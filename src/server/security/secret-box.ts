import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Small helpers for secrets the app stores or hands to the browser.
 * - seal/open: AES-256-GCM for values kept in the database (e.g. a Google refresh token). The key is a
 *   32-byte value in base64 (GSC_TOKEN_KEY); it never touches the database.
 * - sign/verify: HMAC-SHA256 for short-lived values round-tripped through a cookie (OAuth state).
 */

function key(raw: string | undefined, name: string): Buffer {
  const k = Buffer.from((raw ?? "").trim(), "base64");
  if (k.length !== 32) throw new Error(`${name} must be 32 bytes, base64 encoded`);
  return k;
}

/** "v1.<iv>.<tag>.<ciphertext>", all base64url. */
export function seal(plain: string, rawKey = process.env.GSC_TOKEN_KEY): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(rawKey, "GSC_TOKEN_KEY"), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), enc.toString("base64url")].join(".");
}

export function open(sealed: string, rawKey = process.env.GSC_TOKEN_KEY): string {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Unknown sealed value");
  const decipher = createDecipheriv("aes-256-gcm", key(rawKey, "GSC_TOKEN_KEY"), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

export function sign(value: string, secret: string): string {
  return `${value}.${createHmac("sha256", secret).update(value).digest("base64url")}`;
}

/** The signed value, or null when the signature does not match. */
export function verify(signed: string, secret: string): string | null {
  const i = signed.lastIndexOf(".");
  if (i <= 0) return null;
  const value = signed.slice(0, i);
  const expected = Buffer.from(sign(value, secret).slice(i + 1));
  const got = Buffer.from(signed.slice(i + 1));
  return expected.length === got.length && timingSafeEqual(expected, got) ? value : null;
}
