// Recipients of the monthly snapshot email. Plain module so the settings UI, the action and the cron share it.

export const MAX_SNAPSHOT_RECIPIENTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Cleans a comma/newline separated list of addresses. Returns an error for anything that is not an address. */
export function cleanRecipients(raw: string): { ok: true; value: string[] } | { ok: false; error: string } {
  const list = [...new Set(raw.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean))];
  const bad = list.find((e) => !EMAIL_RE.test(e) || e.length > 254);
  if (bad) return { ok: false, error: `"${bad}" is not a valid email address.` };
  if (list.length > MAX_SNAPSHOT_RECIPIENTS) return { ok: false, error: `Add at most ${MAX_SNAPSHOT_RECIPIENTS} recipients.` };
  return { ok: true, value: list };
}
