import type { Citation } from "@/lib/engines/types";
import { domainOf } from "./search-mode";

// Gemini grounding returns vertexaisearch redirect links instead of the real pages.
// Following the first hop (without visiting the destination) gives the real URL, which
// is what the sources view and domain ranking need. Best effort: any failure keeps the
// original link, and the domain hint from the chunk title still applies.
export const GROUNDING_REDIRECT_HOST = "vertexaisearch.cloud.google.com";
const RESOLVE_TIMEOUT_MS = 3000;
const RESOLVE_CONCURRENCY = 5;

export function isGroundingRedirect(url: string): boolean {
  return domainOf(url) === GROUNDING_REDIRECT_HOST && url.includes("/grounding-api-redirect/");
}

async function resolveOne(url: string, fetchImpl: typeof fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS) });
    const location = res.headers.get("location");
    // Drain nothing: the redirect response has no useful body, so cancel it if present.
    void res.body?.cancel().catch(() => {});
    if (!location) return null;
    const target = new URL(location, url).toString();
    if (!/^https?:\/\//i.test(target) || domainOf(target) === GROUNDING_REDIRECT_HOST) return null;
    return target;
  } catch {
    return null;
  }
}

/** Replaces grounding redirect URLs with their destinations. Never throws; keeps order; dedupes by resolved URL. */
export async function resolveGroundingCitations(citations: Citation[], fetchImpl: typeof fetch = fetch): Promise<Citation[]> {
  const targets = citations.map((c, i) => ({ c, i })).filter(({ c }) => isGroundingRedirect(c.url));
  if (targets.length === 0) return citations;

  const resolved = new Map<number, string>();
  let next = 0;
  const worker = async () => {
    while (next < targets.length) {
      const { c, i } = targets[next++];
      const real = await resolveOne(c.url, fetchImpl);
      if (real) resolved.set(i, real);
    }
  };
  await Promise.all(Array.from({ length: Math.min(RESOLVE_CONCURRENCY, targets.length) }, worker));

  const seen = new Set<string>();
  const out: Citation[] = [];
  citations.forEach((c, i) => {
    const real = resolved.get(i);
    const item = real ? { ...c, url: real, domain: domainOf(real) ?? c.domain } : c;
    if (seen.has(item.url)) return;
    seen.add(item.url);
    out.push(item);
  });
  return out;
}
