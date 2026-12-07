// The pricing page promises "reports, exports and share links" on paid plans. The UI hides them for
// the free trial, and every server path enforces it as well, so a direct call cannot get around it.
// (The account-level JSON data export is a data-access right and is NOT gated: see api/export.)
export const REPORTS_UPGRADE_MESSAGE = "Reports, exports and share links are included on paid plans. Upgrade to unlock them.";

export function reportsAllowed(plan: string | null | undefined): boolean {
  return Boolean(plan) && plan !== "trial";
}

// AI crawler analytics (uploaded server logs) is a paid-plan feature, like reports.
export const CRAWLER_UPGRADE_MESSAGE = "AI crawler analytics is included on paid plans. Upgrade to unlock it.";

export function crawlerAnalyticsAllowed(plan: string | null | undefined): boolean {
  return reportsAllowed(plan);
}
