/**
 * Public URL prefix of the admin panel. The routes live in src/app/(staff)/staff, but
 * when ADMIN_PATH is set the proxy serves them ONLY under that prefix and returns
 * 404 for /staff itself. Always build admin links from ADMIN_BASE, never a
 * literal "/staff".
 *
 * SERVER ONLY. Do not import this from a "use client" file: the value must not
 * reach the browser bundle. Server components pass ADMIN_BASE down as a prop.
 * The prefix is defence in depth only (it hides the panel from casual probing);
 * the real protection is the control panel's own sign-in, checked on every staff
 * page and action (see src/server/staff/admin-auth.ts and src/server/staff/staff.ts).
 *
 * NEXT_PUBLIC_ADMIN_PATH is read as a deprecated fallback so existing
 * deployments keep working; it is inlined into client JS wherever a client
 * bundle references it, so move the value to ADMIN_PATH.
 */
export function adminPathSegment(): string {
  return (process.env.ADMIN_PATH || process.env.NEXT_PUBLIC_ADMIN_PATH || "").replace(/^\/+|\/+$/g, "");
}

export const ADMIN_BASE = `/${adminPathSegment() || "staff"}`;

/** The control panel's own sign-in page (served from src/app/(staff)/staff-login, see the proxy). */
export const ADMIN_LOGIN_PATH = `${ADMIN_BASE}/login`;

/** One-time page where a new staff account chooses its password (served from src/app/(staff)/staff-login/setup). */
export const ADMIN_SETUP_PATH = `${ADMIN_BASE}/setup`;

/**
 * A post-login destination is honoured only if it is a path on this site under
 * the admin prefix or the client portal (/client). Anything else (absolute URLs,
 * //host, other paths) is ignored.
 */
export function safeAdminNext(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  const path = value.split(/[?#]/)[0];
  if (path === ADMIN_BASE || path.startsWith(`${ADMIN_BASE}/`)) return value;
  return path === "/client" || path.startsWith("/client/") ? value : null;
}
