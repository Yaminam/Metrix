// Move rules for the 2026-12 codebase restructure. See docs/architecture.md for the target layout.
// Rules are tried in order; the first match wins. Paths are repo-relative with forward slashes.
// A file under src/lib or src/components that matches no rule makes the run fail, so new files
// always get an explicit home.

/** Move a whole directory (or a single file) from `from` to `to`, keeping everything below it. */
const dir = (from, to) => ({ from, to, kind: "dir" });
/** Move one file. */
const file = (from, to) => ({ from, to, kind: "file" });

const APP = "src/app";
const group = (name, entries) => entries.map((e) => dir(`${APP}/${e}`, `${APP}/(${name})/${e}`));

export const RULES = [
  // ── Route groups (URLs are unchanged). Metadata images (opengraph-image, icon, sitemap, robots)
  // must never sit inside a group: Next adds a hash suffix to their URLs there. That is why blog/,
  // opengraph-image.tsx, robots.ts and sitemap.ts stay at the app root.
  ...group("marketing", [
    "page.tsx", "about", "ai-transparency", "compare", "contact", "delivery", "dpa", "dpdp", "legal",
    "platform", "platforms", "pricing", "privacy", "product", "refunds", "security", "soc2-readiness",
    "terms", "tools", "waitlist",
  ]),
  ...group("auth", ["accept-terms", "auth", "forgot-password", "invite", "login", "signup"]),
  ...group("workspace", ["account", "billing", "dashboard", "orgs"]),
  ...group("portal", ["client", "reports"]),
  // staff/layout.tsx stays inside staff/: hoisting it to (staff)/layout.tsx would gate /staff-login too.
  ...group("staff", ["staff", "staff-login"]),
  ...group("feeds", ["[filename]", "ai", "feed.xml", "indexnow-key.txt", "llms.txt", "llms-full.txt"]),

  // ── src/config: static, leaf configuration and registries.
  file("src/lib/site.ts", "src/config/site.ts"),
  file("src/lib/engines.ts", "src/config/engines.ts"),
  file("src/lib/countries.ts", "src/config/countries.ts"),
  file("src/lib/legal.ts", "src/config/legal-entity.ts"),
  file("src/lib/disposable-domains.ts", "src/config/disposable-domains.ts"),

  // ── src/content: marketing, blog and legal copy.
  file("src/lib/blog-content.ts", "src/content/blog.ts"),
  file("src/lib/blog-redirects.ts", "src/content/blog-redirects.ts"),
  file("src/lib/compare-content.ts", "src/content/compare.ts"),
  file("src/lib/legal-content.ts", "src/content/legal.ts"),
  file("src/lib/marketing-content.ts", "src/content/marketing.ts"),
  file("src/lib/marketing-extras.ts", "src/content/marketing-extras.ts"),
  file("src/lib/marketing-seo.ts", "src/content/marketing-seo.ts"),
  file("src/lib/landing-faq.ts", "src/content/landing-faq.ts"),
  file("src/components/landing/demo-data.ts", "src/content/demo-data.ts"),

  // ── src/server: server-only services (secrets, providers, privileged clients, Node APIs).
  file("src/lib/supabase/server.ts", "src/server/supabase/server.ts"),
  file("src/lib/supabase/service.ts", "src/server/supabase/service.ts"),
  file("src/lib/supabase/proxy.ts", "src/server/supabase/proxy.ts"),
  file("src/lib/action-guards.ts", "src/server/auth/action-guards.ts"),
  ...["rate-limit", "rate-limit-memory", "client-ip", "secret-box", "verify-bearer", "geo"].map((n) =>
    file(`src/lib/${n}.ts`, `src/server/security/${n}.ts`),
  ),
  ...["admin-auth", "admin-audit", "admin-path", "staff", "staff-accounts"].map((n) =>
    file(`src/lib/${n}.ts`, `src/server/staff/${n}.ts`),
  ),
  file("src/lib/project-context.ts", "src/server/workspace/project-context.ts"),
  file("src/lib/client-portal.ts", "src/server/workspace/client-portal.ts"),
  ...["account", "account-deletion", "online", "page-data", "reminders", "subscription", "trial-emails"].map((n) =>
    file(`src/lib/billing/${n}.ts`, `src/server/billing/${n}.ts`),
  ),
  file("src/lib/plan-rows.ts", "src/server/billing/plan-rows.ts"),
  file("src/lib/trial-guard.ts", "src/server/billing/trial-guard.ts"),
  dir("src/lib/dodo", "src/server/billing/dodo"),
  // engines/: four isomorphic files stay in lib, the providers move to server.
  file("src/lib/engines/types.ts", "src/lib/engines/types.ts"),
  file("src/lib/engines/localize.ts", "src/lib/engines/localize.ts"),
  file("src/lib/engines/failure-cost.ts", "src/lib/engines/failure-cost.ts"),
  file("src/lib/engines/model-tiers.ts", "src/lib/engines/model-tiers.ts"),
  dir("src/lib/engines", "src/server/engines"),
  file("src/lib/analysis/brands.ts", "src/lib/analysis/brands.ts"),
  file("src/lib/analysis/types.ts", "src/lib/analysis/types.ts"),
  dir("src/lib/analysis", "src/server/analysis"),
  file("src/lib/runs/plan.ts", "src/lib/runs/plan.ts"),
  file("src/lib/runs/pool.ts", "src/lib/runs/pool.ts"),
  file("src/lib/runs/rules.ts", "src/lib/runs/rules.ts"),
  file("src/lib/runs/usage.ts", "src/lib/runs/usage.ts"),
  dir("src/lib/runs", "src/server/runs"),
  ...["data", "methodology", "runner", "schedule"].map((n) => file(`src/lib/brand-index/${n}.ts`, `src/server/brand-index/${n}.ts`)),
  ...["store", "stream"].map((n) => file(`src/lib/botlogs/${n}.ts`, `src/server/botlogs/${n}.ts`)),
  ...["authorize", "dashboard-report", "share-access", "snapshot-email"].map((n) =>
    file(`src/lib/reports/${n}.ts`, `src/server/reports/${n}.ts`),
  ),
  ...["check", "net", "project"].map((n) => file(`src/lib/readiness/${n}.ts`, `src/server/readiness/${n}.ts`)),
  ...["draft", "scrape"].map((n) => file(`src/lib/onboarding/${n}.ts`, `src/server/onboarding/${n}.ts`)),
  ...["suggest", "suggest-seeds"].map((n) => file(`src/lib/prompts/${n}.ts`, `src/server/prompts/${n}.ts`)),
  file("src/lib/prompt-templates-db.ts", "src/server/prompts/templates-db.ts"),
  file("src/lib/opportunities/analyze.ts", "src/server/opportunities/analyze.ts"),
  file("src/lib/entity/facts.ts", "src/server/entity/facts.ts"),
  file("src/lib/team/load.ts", "src/server/team/load.ts"),
  file("src/lib/gsc-oauth.ts", "src/server/gsc/oauth.ts"),
  file("src/lib/gsc-state.ts", "src/server/gsc/state.ts"),
  file("src/lib/gsc-store.ts", "src/server/gsc/store.ts"),
  dir("src/lib/api", "src/server/public-api"),
  dir("src/lib/mcp", "src/server/mcp"),
  file("src/lib/blog/service.ts", "src/server/blog/service.ts"),
  file("src/lib/site-content/service.ts", "src/server/site-content/service.ts"),
  file("src/lib/spend-alerts.ts", "src/server/spend/alerts.ts"),
  file("src/lib/provider-budget.ts", "src/server/spend/provider-budget.ts"),
  file("src/lib/email.ts", "src/server/email/send.ts"),
  file("src/lib/emails.ts", "src/server/email/messages.ts"),
  file("src/lib/email-template.ts", "src/server/email/template.ts"),
  file("src/lib/slack.ts", "src/server/integrations/slack.ts"),
  file("src/lib/ga-server.ts", "src/server/integrations/ga-server.ts"),
  file("src/lib/indexnow.ts", "src/server/integrations/indexnow.ts"),
  file("src/lib/og-card.tsx", "src/server/seo/og-card.tsx"),

  // ── src/lib: isomorphic code. Renames that drop a prefix now carried by the folder.
  file("src/lib/actions/measure.ts", "src/server/action-items/measure.ts"),
  dir("src/lib/actions", "src/lib/action-items"),
  file("src/lib/commercials.ts", "src/lib/billing/commercials.ts"),
  file("src/lib/credits.ts", "src/lib/billing/credits.ts"),
  file("src/lib/plan-extras.ts", "src/lib/billing/plan-extras.ts"),
  file("src/lib/gsc-csv.ts", "src/lib/gsc/csv.ts"),
  file("src/lib/gsc-demand.ts", "src/lib/gsc/demand.ts"),
  file("src/lib/strengths.ts", "src/lib/metrics/strengths.ts"),
  file("src/lib/prompt-templates.ts", "src/lib/prompts/templates.ts"),
  file("src/lib/spend.ts", "src/lib/spend/guard.ts"),
  file("src/lib/calibration.ts", "src/lib/spend/calibration.ts"),
  file("src/lib/formatted-response.tsx", "src/components/answer/formatted-response.tsx"),
  // Everything else already in src/lib stays where it is.
  dir("src/lib", "src/lib"),

  // ── Shared components.
  file("src/components/ui.tsx", "src/components/ui/app-kit.tsx"),
  file("src/components/modal.tsx", "src/components/ui/modal.tsx"),
  dir("src/components/ui", "src/components/ui"),
  file("src/components/landing/engine-logo.tsx", "src/components/brand/engine-logo.tsx"),
  file("src/components/landing/engine-brand.ts", "src/components/brand/engine-brand.ts"),
  dir("src/components/brand", "src/components/brand"),
  dir("src/components/charts", "src/components/charts"),
  // App-wide plan-limit modal host: mounted by the root layout and the shared app kit.
  file("src/components/upgrade-prompt.tsx", "src/components/billing/upgrade-prompt.tsx"),
  file("src/components/theme-provider.tsx", "src/components/theme/theme-provider.tsx"),
  file("src/components/theme-toggle.tsx", "src/components/theme/theme-toggle.tsx"),
  ...["analytics-event", "google-analytics", "no-analytics", "site-counter"].map((n) =>
    file(`src/components/${n}.tsx`, `src/components/analytics/${n}.tsx`),
  ),

  // ── Features.
  ...["app-shell", "app-sidebar-nav", "sidebar-workspace", "brand-switcher", "workspace-switcher", "header-actions",
    "command-palette", "sign-out-item", "subscription-banner"].map((n) =>
    file(`src/components/${n}.tsx`, `src/features/workspace/components/shell/${n}.tsx`),
  ),
  file("src/components/dashboard/credits-meter.tsx", "src/features/workspace/components/shell/credits-meter.tsx"),
  ...["workspace-onboarding", "workspace-picker", "pending-invites", "brand-picker", "light-header"].map((n) =>
    file(`src/components/dashboard/${n}.tsx`, `src/features/workspace/components/${n}.tsx`),
  ),
  ...["run-animation.tsx", "run-api.ts", "run-dialog.tsx", "run-history-list.tsx", "run-host.tsx", "run-progress.tsx", "run-types.ts"].map(
    (n) => file(`src/components/dashboard/${n}`, `src/features/runs/components/${n}`),
  ),
  ...["api-keys-card", "branding-card", "team-card", "client-access-card", "data-privacy-card", "brand-settings-view",
    "brand-danger-zone", "slack-settings", "snapshot-email-settings"].map((n) =>
    file(`src/components/dashboard/${n}.tsx`, `src/features/settings/components/${n}.tsx`),
  ),
  dir("src/components/dashboard", "src/features/dashboard/components"),
  ...["auth-fields", "auth-logo-wall", "auth-shell", "auth-submit", "password-field", "pending-domain", "google-icon", "signup-tracker"].map(
    (n) => file(`src/components/landing/${n}.tsx`, `src/features/auth/components/${n}.tsx`),
  ),
  dir("src/components/landing", "src/features/marketing/components"),
  file("src/components/legal/legal-page.tsx", "src/features/marketing/components/legal/legal-page.tsx"),
  dir("src/components/account", "src/features/account/components"),
  dir("src/components/ai-crawlers", "src/features/ai-crawlers/components"),
  dir("src/components/billing", "src/features/billing/components"),
  dir("src/components/blog", "src/features/blog/components"),
  dir("src/components/onboarding", "src/features/onboarding/components"),
  dir("src/components/readiness", "src/features/readiness/components"),
  dir("src/components/reports", "src/features/reports/components"),
  dir("src/components/staff", "src/features/staff/components"),
];

/** Returns the new path for `p`, or null when no rule matches. */
export function target(p) {
  for (const r of RULES) {
    if (r.kind === "file" && p === r.from) return r.to;
    if (r.kind === "dir" && (p === r.from || p.startsWith(r.from + "/"))) return r.to + p.slice(r.from.length);
  }
  return null;
}
