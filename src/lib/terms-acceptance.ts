import type { User } from "@supabase/supabase-js";

/**
 * Version of the Terms of Use + Privacy Policy a user must have agreed to.
 * Bump it when either document changes materially: everyone is sent back
 * through /accept-terms on their next visit to re-agree.
 */
export const TERMS_VERSION = "2026-09";

export const ACCEPT_TERMS_PATH = "/accept-terms";

// Stored on the user's own auth metadata, so the proxy's existing getUser()
// call can check it without an extra database query.
// COMPLIANCE ONLY, never authorization: user_metadata is writable by the user
// themselves (supabase.auth.updateUser), so a determined user can mark the terms
// as accepted without agreeing. Nothing about access control may depend on it.
export function hasAcceptedTerms(user: User): boolean {
  return user.user_metadata?.terms_version === TERMS_VERSION;
}

/**
 * Only ever continue to a path on this site. Rejects absolute URLs, //host,
 * backslashes (browsers read "/\evil.com" as "//evil.com"), control characters
 * and whitespace, and encoded forms of those.
 */
export function safeNextPath(raw: string | null | undefined): string {
  const fallback = "/dashboard";
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith(ACCEPT_TERMS_PATH)) return fallback;
  if (/[\\\s\u0000-\u001f\u007f]/.test(raw)) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return fallback;
  }
  if (/[\\\s\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith("//")) return fallback;
  return raw;
}
