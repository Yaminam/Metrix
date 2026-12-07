import { looksLikeDomain, normalizeDomainInput } from "@/lib/onboarding/flow";

/** Domain helpers for /platform/get-a-free-brand-report: clean what the visitor typed and derive a display name. */

/** "acme-shoes.co.uk" -> "Acme Shoes". Empty when nothing usable was typed. */
export function nameFromDomain(raw: string) {
  const host = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  const label = host.split(".")[0] ?? "";
  return label
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ")
    .slice(0, 28);
}

/** The visitor's input as a bare host, or null when it is not a plausible public domain. */
export function cleanDomain(raw: string | undefined | null): string | null {
  const host = normalizeDomainInput(String(raw ?? "").slice(0, 253));
  return looksLikeDomain(host) ? host : null;
}
