// Billing cycles, mirrored from the SQL in migration 0062 (billing_cycle_start / billing_cycle_index).
// Credits belong to a cycle anchored to a paid term: cycle n starts at termStart + n months, always
// computed from the anchor, so a term that starts on the 31st gives 31 Jan, 28/29 Feb, 31 Mar.
// All dates are UTC calendar dates as "YYYY-MM-DD".

const DAY = 86_400_000;

function parts(d: string): [number, number, number] {
  const [y, m, day] = d.split("-").map(Number);
  return [y, m, day];
}

function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** termStart plus n calendar months, clamping the day to the target month's length. */
export function cycleStart(termStart: string, n: number): string {
  const [y, m, day] = parts(termStart);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

/** Which cycle of the term contains `on`. Capped to the term's own cycles (the last day of a term is still its last). */
export function cycleIndex(termStart: string, months: number, on: string): number {
  const [sy, sm] = parts(termStart);
  const [oy, om] = parts(on);
  let n = (oy - sy) * 12 + (om - sm);
  if (cycleStart(termStart, n) > on) n -= 1;
  return Math.min(months - 1, Math.max(0, n));
}

/** Start dates of every cycle in a term. */
export function cyclesInTerm(termStart: string, months: number): string[] {
  return Array.from({ length: months }, (_, n) => cycleStart(termStart, n));
}

export type TermLike = { termStart: string; termEnd: string; months: number };

/** The term covers `on` from its first day to its last day inclusive (a renewal starts the day the old term ends). */
export function termCovers(t: TermLike, on: string): boolean {
  return t.termStart <= on && on <= t.termEnd;
}

/**
 * When the allowance next renews: the next cycle inside the term, or, in the last cycle, the day the term ends
 * (renewal). Null when the term does not cover the date.
 */
export function nextReset(t: TermLike, on: string): string | null {
  if (!termCovers(t, on)) return null;
  const idx = cycleIndex(t.termStart, t.months, on);
  return idx + 1 < t.months ? cycleStart(t.termStart, idx + 1) : t.termEnd;
}

/** Whole days from `from` to `to` (negative once `to` has passed). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY);
}

export function addDaysIso(d: string, n: number): string {
  const [y, m, day] = parts(d);
  return iso(Date.UTC(y, m - 1, day) + n * DAY);
}
