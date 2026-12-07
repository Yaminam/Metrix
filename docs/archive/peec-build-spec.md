# Metrix: on-demand, search-backed visibility (build spec)

Goal: work like Peec AI, but with (1) runs that start ONLY when a customer clicks Run, (2) official provider APIs with
web search (no scraping, no new paid services), (3) plans measured in run credits, ~90% margin on API cost at full use.

## Non-negotiables
- No automated AI spend. Nothing runs on a timer. The old daily cron must never run checks.
- All new behaviour that costs money is behind `WEB_SEARCH_MODE` (`on` | `off`, default `off`) until cutover.
- Customer-facing text must be customer-safe: never show provider names in errors, env var names, or raw API messages. Log details with console.error, show plain wording ("We couldn't ... Please try again in a few minutes.").
- No em dashes in any text you write (use commas, colons or hyphens).
- Admin links use `ADMIN_BASE` from `@/lib/admin-path`, never a literal "/staff".
- Follow the surrounding code style. Read `AGENTS.md`: this Next.js (16) differs from older versions; check `node_modules/next/dist/docs/` before using framework APIs.
- Theme tokens only for colours (text-text, text-text-muted, text-text-faint, bg-canvas, bg-paper, border-line, text-red, text-amber, text-chart-positive). Must work in dark mode and on phone width.
- Tests live in `tests/*.test.ts` (vitest include is `tests/**/*.test.ts`). Import app code with the `@/` alias.
- Before you finish run: `npx tsc --noEmit -p tsconfig.json`, `npx eslint <your files>`, `npx vitest run`. All must be clean for your files.
- Do NOT edit files owned by another workstream. If you need a change elsewhere, say so in your report.

## Data model (already written: `supabase/migrations/0047_credits_runs_search.sql`, tested on a fresh Postgres)
- `plan_limits`: `credits_per_month` (trial 20 one-time, starter 490, pro 1290, advanced 2990), `priority_prompts` (0/10/25/60), paid plans allow all 5 engines.
- `prompts`: `topic_id`, `intent`, `is_branded`, `is_priority` (DB trigger caps priority prompts per plan, error text starts `plan_limit_priority:`).
- `runs` (kind quick|standard|full|small; status queued|running|done|failed|cancelled; counters; credits_reserved/used; cost_usd), `check_jobs` (one row per prompt+engine: pending|running|done|failed, locked_at for claiming).
- `checks` gained: `run_id, web_search, model, search_queries jsonb, tokens_in, tokens_out, search_cost_usd, analysis_cost_usd, credits`.
- `credit_ledger` + SQL functions (service role only): `credits_ensure_grant(org)`, `credits_balance(org)`, `credits_reserve(org, run, credits) -> boolean`, `credits_settle(org, run, actual) -> void` (idempotent). 1 credit = about $0.01 (`src/lib/billing/credits.ts`).
- `check_sources(check_id, url, domain, title, url_type, domain_type, position)`, `brands(project_id, name, domain, kind own|competitor|discovered, aliases)`, `check_brands(check_id, brand_id, position, sentiment, mentions, snippet)`, `domain_types(domain, type, source)`, `app_settings(key, value)` (row `spend` = `{"monthly_cap_usd": 150, "paused": false}`), RPC `provider_spend(from)`.
- Local test database: Postgres 16 is running with all migrations applied: `psql -h /tmp -p 54329 -U postgres -d vos`. Make YOUR OWN copy first: `createdb -h /tmp -p 54329 -U postgres -T vos vos_<yourname>` and only touch that copy. Add roles/stubs are already there (anon, authenticated, service_role, auth.users, auth.uid()).
- New migrations you need: use ONLY your assigned number (0048 runs, 0049 metrics, 0050 admin, 0051 analysis) and test the whole chain on your copy.

## Run kinds (`src/lib/runs/plan.ts`, done and tested)
quick = priority prompts on all enabled engines; standard = all active prompts on ChatGPT+Perplexity; full = both; small = up to 10 chosen prompts on ChatGPT+Perplexity. Engines used = engines enabled for the brand AND allowed by the plan.
Credits: reserve the estimate at run start (`credits_reserve`), charge the real measured cost at the end (`credits_settle`), failed answers cost nothing. Trial = 20 credits total and stops after 7 days (`orgs.trial_ends_at`).

## Contracts between workstreams

### Engine layer (workstream A1)
Connector signature unchanged: `(promptText, tier, locale) => Promise<EngineCheckResult>` (see `src/lib/engines/types.ts`: rawText, citations[{url,title,domain}], costUsd (tokens + search fees), searchCostUsd, searchQueries, webSearchUsed, model, tokensIn, tokensOut).
`searchEnabled()` in `src/server/engines/search-mode.ts` reads `WEB_SEARCH_MODE`; when off, behaviour is exactly today's. Use every provider's OFFICIAL search tool, cheap default models, and cap Grok search at 2 sources. `tierForPlan` must return "cheap" for every plan (per-project overrides stay).

### Analysis (workstream A2)
Implements `analyseAnswer` and `persistAnalysis` in `src/server/analysis/index.ts` against the types in `src/lib/analysis/types.ts` (do not change those exported types without telling the run-engine workstream). `persistAnalysis` must keep writing `check_results` with identical meaning so existing dashboards keep working, and additionally upserts `brands`, writes `check_brands` and `check_sources`.

### Run engine (workstream A3)
Exports (in `src/server/runs/index.ts`): `createRun({ projectId, userId, kind, selectedPromptIds? })` -> `{ ok: true, runId, estCredits, jobs } | { ok: false, code, error }` (customer-safe errors; codes: not_allowed, trial_expired, no_prompts, no_engines, insufficient_credits, run_in_progress, spend_paused, cooldown, engine_unavailable); `previewRun({ projectId, kind, selectedPromptIds? })` (no side effects: credits estimate, balance, jobs count); `processRun(runId, { budgetMs })` (claims pending jobs, runs `runCheck` then `analyseAnswer`+`persistAnalysis`, writes `checks`, settles credits when finished, re-invokes itself); `getRunProgress(runId)`; `cancelRun(runId)`; `getCreditsSummary(orgId)`.
HTTP: `POST /api/runs/worker` (Bearer `CRON_SECRET`), used to continue a run without any timer. Also a lazy sweeper that fails jobs stuck `running` for more than 10 minutes.

### Run UI (workstream A4) and pages (A5), commercials (A6)
UI calls the server actions in `src/app/(workspace)/orgs/[orgId]/projects/[projectId]/run-actions.ts` (A3 writes them): `startRun`, `previewRunAction`, `runProgress`, `cancelRunAction`.

## File ownership
- A1 engines: `src/config/engines/{openai,gemini,claude,perplexity,grok,run-check,types,model-tiers,localize,search-mode}.ts`, tests `tests/engines-*.test.ts`.
- A2 analysis: `src/server/engines/extract.ts`, `src/lib/analysis/**`, `supabase/migrations/0051_analysis.sql` (only if needed), tests `tests/analysis-*.test.ts`.
- A3 run engine: `src/lib/runs/**` (except `plan.ts`, keep it), `src/lib/spend/guard.ts`, `src/lib/engines/execute.ts`, `src/app/api/runs/**`, `src/app/api/cron/run-checks/route.ts`, `src/app/orgs/[orgId]/projects/[projectId]/check-actions.ts`, `.../run-actions.ts`, `supabase/migrations/0048_runs_rpc.sql`, tests `tests/runs-*.test.ts`.
- A4 run UI: `src/components/dashboard/run-*.tsx` (new), `overview-dashboard.tsx`, `prompts-view.tsx`, `run-history-list.tsx`, `visibility-view.tsx` (run buttons and empty states only), `src/features/workspace/components/shell/app-shell.tsx` (credits meter), prompt actions for the priority toggle in `src/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions.ts`.
- A5 pages: `src/app/orgs/[orgId]/projects/[projectId]/{sources,ranking,chats}/**`, `src/components/dashboard/{sources,ranking,chats}-view.tsx`, `src/lib/metrics/{sources,ranking,chats}.ts`, `src/features/workspace/components/shell/app-sidebar-nav.tsx`, `supabase/migrations/0049_metrics.sql`.
- A6 commercials: `src/features/marketing/components/pricing.tsx` (+ pricing copy elsewhere on the landing pages), `src/app/(workspace)/orgs/[orgId]/billing/page.tsx`, `src/app/staff/**` (spend, credits, settings, operations, org detail), `src/lib/billing/**` copy, `supabase/migrations/0050_admin.sql`, `.env.local.example`, `docs/deploy-env.md`.
