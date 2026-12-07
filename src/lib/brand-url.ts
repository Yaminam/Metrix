// A brand is a host plus, optionally, the page paths that belong to it. Most brands own a whole
// site (acme.com), but a sub-brand can live inside a parent site (vipbags.com/caprese) or a
// marketplace (amazon.in/stores/acme). The paths are what keep a parent site from being counted
// as the brand. Pure and dependency-free so the onboarding wizard and the server share it.

export const MAX_BRAND_PATHS = 10;
const MAX_PATH_LENGTH = 120;

const SAFE_PATH = /^\/[a-z0-9._~%!$&'()*+,;=:@/-]*$/;

/** "/Caprese/?x=1#y" -> "/caprese". Root, empty and unusable input -> "". */
export function normalizePathPrefix(raw: string | null | undefined): string {
  let p = String(raw ?? "").trim().toLowerCase();
  if (!p) return "";
  p = p.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/, ""); // a full URL was pasted: keep only its path
  p = p.replace(/[?#].*$/, "");
  if (!p.startsWith("/")) p = `/${p}`;
  p = p.replace(/\/{2,}/g, "/").replace(/\/+$/, "");
  if (!p || p.length > MAX_PATH_LENGTH || !SAFE_PATH.test(p)) return "";
  return p;
}

/**
 * Cleans a list of prefixes: normalised, no root, no duplicates, and no prefix already covered by a
 * shorter one ("/caprese" already covers "/caprese/bags"). Accepts a list or one comma/newline string.
 */
export function normalizePathList(raw: readonly (string | null | undefined)[] | string | null | undefined): string[] {
  const items = typeof raw === "string" ? raw.split(/[\n,]+/) : [...(raw ?? [])];
  const out: string[] = [];
  for (const item of items) {
    const p = normalizePathPrefix(item);
    if (p && !out.includes(p)) out.push(p);
  }
  out.sort((a, b) => a.length - b.length);
  const kept: string[] = [];
  for (const p of out) if (!kept.some((k) => pathUnderPrefix(p, k))) kept.push(p);
  return kept.slice(0, MAX_BRAND_PATHS);
}

/** "https://www.VIPBags.com/Caprese/?a=1" -> { host: "vipbags.com", path: "/caprese" }. Path is "" for a bare host. */
export function parseBrandUrl(input: string | null | undefined): { host: string; path: string } | null {
  const s = String(input ?? "").trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  if (!s) return null;
  const cut = s.search(/[/?#]/);
  const hostPart = cut === -1 ? s : s.slice(0, cut);
  const rest = cut === -1 ? "" : s.slice(cut);
  const host = hostPart.replace(/^[^@]*@/, "").replace(/:\d+$/, "").replace(/^www\d?\./, "").replace(/\.+$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
  return { host, path: rest.startsWith("/") ? normalizePathPrefix(rest) : "" };
}

/** Host (no www) and path (lowercased, no query, no trailing slash) of a citation URL. Null when it is not a URL. */
export function urlHostAndPath(url: string | null | undefined): { host: string; path: string } | null {
  const raw = String(url ?? "").trim();
  if (!raw) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    let path = u.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      /* keep the raw path */
    }
    return {
      host: u.hostname.toLowerCase().replace(/^www\d?\./, "").replace(/\.+$/, ""),
      path: path.toLowerCase().replace(/\/{2,}/g, "/").replace(/\/+$/, ""),
    };
  } catch {
    return null;
  }
}

/** True when `path` is the prefix or lies under it ("/caprese" matches "/caprese" and "/caprese/bags", not "/capresexyz"). */
export function pathUnderPrefix(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** The first prefix that covers `path`, or null. */
export function matchPathPrefix(path: string, prefixes: readonly string[]): string | null {
  return prefixes.find((p) => pathUnderPrefix(path, p)) ?? null;
}

/** Label for a scoped brand's pages in lists keyed by domain: "vipbags.com/caprese". */
export function scopedKey(host: string, prefix: string): string {
  return `${host}${prefix}`;
}
