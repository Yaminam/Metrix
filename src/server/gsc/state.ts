import "server-only";
import { randomBytes } from "node:crypto";
import { sign, verify } from "@/server/security/secret-box";

/**
 * OAuth state for the Search Console connect flow. Google gets only a random nonce; the cookie holds
 * the nonce with the org, brand, user and expiry, HMAC-signed so it cannot be edited in the browser.
 */
export const GSC_STATE_COOKIE = "vos_gsc_oauth";
export const GSC_STATE_TTL_MS = 10 * 60_000;

export type GscState = { nonce: string; orgId: string; projectId: string; userId: string; exp: number };

/** The HMAC key, or null when GSC_TOKEN_KEY is not set: never sign with a guessable constant. */
function secret(): string | null {
  const key = process.env.GSC_TOKEN_KEY?.trim();
  return key ? `gsc-state:${key}` : null;
}

export function makeGscState(input: Omit<GscState, "nonce" | "exp">, now = Date.now()): { cookie: string; nonce: string } {
  const key = secret();
  if (!key) throw new Error("GSC_TOKEN_KEY is not set");
  const state: GscState = { ...input, nonce: randomBytes(18).toString("base64url"), exp: now + GSC_STATE_TTL_MS };
  return { cookie: sign(Buffer.from(JSON.stringify(state)).toString("base64url"), key), nonce: state.nonce };
}

/** The state when the cookie is authentic, unexpired and matches the nonce Google sent back. */
export function readGscState(cookie: string | undefined, nonce: string | null, now = Date.now()): GscState | null {
  const key = secret();
  if (!cookie || !nonce || !key) return null;
  const raw = verify(cookie, key);
  if (!raw) return null;
  try {
    const s = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as GscState;
    if (s.nonce !== nonce || typeof s.exp !== "number" || s.exp < now) return null;
    return s;
  } catch {
    return null;
  }
}
