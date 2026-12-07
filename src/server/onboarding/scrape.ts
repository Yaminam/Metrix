import { normalizePathPrefix } from "@/lib/brand-url";
import { normalizeDomain, safeFetch } from "@/server/readiness/net";

// Best-effort homepage scrape used only to ground the AI-drafted brand
// profile in real page content instead of guessing from the domain name
// alone. Any failure (unreachable, timeout, no matching tags) degrades to
// `null` - the caller must handle that, never block onboarding on it.
//
// The domain is user-supplied, so the request goes through the same SSRF-safe
// fetcher as the public readiness checker: public addresses only, ports 80/443,
// re-validated redirects, a 5s deadline and a 1.5MB body cap.

export function parseSiteMeta(html: string): { title: string | null; description: string | null } | null {
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);

  const title = titleMatch?.[1]?.trim() || null;
  const description = descMatch?.[1]?.trim() || null;
  if (!title && !description) return null;
  return { title, description };
}

export async function scrapeSiteMeta(domain: string, path = ""): Promise<{ title: string | null; description: string | null } | null> {
  const host = normalizeDomain(domain);
  if (!host) return null;
  try {
    // The brand's own page when it lives inside a parent site (vipbags.com/caprese), else the homepage.
    const page = await safeFetch(host, normalizePathPrefix(path) || "/", { allowHttpFallback: true });
    if (!page.ok) return null;
    return parseSiteMeta(page.body);
  } catch {
    return null;
  }
}
