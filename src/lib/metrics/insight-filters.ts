import { ENGINE_META, ENGINE_ORDER, MARKETED_ENGINES, type EngineId } from "@/config/engines";

// Shared filter handling for the Ranking, Sources and Chats pages. Filters live in
// the URL (?days=30&engine=chatgpt) so every view is linkable and server-rendered.

export const PERIOD_OPTIONS = [
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
  { value: "90", label: "Last 90 days", days: 90 },
  { value: "all", label: "All time", days: null },
] as const;

/** null means all time. Unknown input falls back to 30 days. */
export function parseDays(value: string | undefined): number | null {
  if (value === "all") return null;
  const hit = PERIOD_OPTIONS.find((p) => p.value === value);
  return hit ? hit.days : 30;
}

export function periodValue(days: number | null): string {
  return days === null ? "all" : String(days);
}

export function periodLabel(days: number | null): string {
  return PERIOD_OPTIONS.find((p) => p.days === days)?.label ?? "Last 30 days";
}

/** Returns a known engine id or null (all engines). */
export function parseEngine(value: string | undefined): EngineId | null {
  return (ENGINE_ORDER as readonly string[]).includes(value ?? "") ? (value as EngineId) : null;
}

export function engineOptions() {
  return [{ value: "all", label: "All engines" }, ...MARKETED_ENGINES.map((id) => ({ value: id, label: ENGINE_META[id].label }))];
}

export function engineLabel(id: string): string {
  return id in ENGINE_META ? ENGINE_META[id as EngineId].label : id;
}

/** Builds a same-page href with some params replaced. Empty, "all" and undefined values are dropped. */
export function filterHref(current: Record<string, string | undefined>, overrides: Record<string, string | undefined>): string {
  const merged = { ...current, ...overrides };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) {
    if (v !== undefined && v !== "" && v !== "all") qs.set(k, v);
  }
  const s = qs.toString();
  return s ? `?${s}` : "?";
}

export function pct(part: number, whole: number, digits = 0): number {
  if (!whole || whole <= 0) return 0;
  const f = 10 ** digits;
  return Math.round((part / whole) * 100 * f) / f;
}

/** Bare host for a logo lookup: strips scheme, credentials, path and port. Null when nothing usable is left. */
export function logoHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const host = raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^[^@/]*@/, "")
    .split(/[/?#:]/)[0]
    .replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

export function faviconUrl(domain: string, size = 64): string {
  const host = logoHost(domain) ?? domain;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}`;
}
