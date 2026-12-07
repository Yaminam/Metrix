# Production environment variables

Set these on your host. Never commit real values. Names only are listed here.

## Required
| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://visibilityos.ai` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project `kawaszeeenakyznxgket` only |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only. Never expose to the browser |
| `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`, `PERPLEXITY_API_KEY`, `XAI_API_KEY` | Server only |
| `GOOGLE_AI_MODE_API_URL`, `GOOGLE_AI_MODE_API_KEY`, `GOOGLE_AI_MODE_COST_USD` | Server only. Our search-data API for the Google AI Mode engine (off until set and the engine is activated) |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GSC_TOKEN_KEY` | Server only. Search Console login (read-only). Redirect URI `{SITE_URL}/api/gsc/callback`. `GSC_TOKEN_KEY` = 32 random bytes, base64; rotating it disconnects every brand (stored tokens can no longer be decrypted) |
| `RESEND_API_KEY` | Server only |
| `EMAIL_FROM` | `Metrix <hello@visibilityos.ai>` |
| `STAFF_EMAILS` | `abrar.navalur@garageaistack.com,saurabh@garagecollective.agency,anjali@garagecollective.agency`. Main-app perks only (e.g. the run rate-limit exemption); does not open the control panel |
| `ADMIN_PATH` | Control panel URL prefix, e.g. `hq-abc123`. The panel is served only at `/<value>` and its sign-in at `/<value>/login`; `/staff` returns 404. Server-only runtime value, never shipped to browsers. Defence in depth only: the control panel's own sign-in (accounts in the `staff_accounts` table, sessions signed with `ADMIN_SESSION_SECRET`) is the real protection and is enforced on every staff page and action. `NEXT_PUBLIC_ADMIN_PATH` still works as a deprecated fallback, but it is baked into browser JS: rename it and rebuild |
| `ADMIN_SESSION_SECRET` | 32+ random characters; signs the control panel session cookie. Unset = control panel sign-in disabled. Rotating it signs everyone out of the panel |
| `STAFF_NOTIFY_EMAIL` | `support@visibilityos.ai` |
| `CRON_SECRET` | Long random string. The scheduler sends it as a Bearer token |

## Optional
| Variable | Notes |
|---|---|
| `STAFF_ROLES` | `email:role` overrides (super_admin, billing, content, support) |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID` | Consent-gated analytics |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry project `visibility-os-web`. Only reports from production builds |
| `SENTRY_AUTH_TOKEN` | Build-time only (not runtime). Uploads source maps so error traces show real code. Create at Sentry > Settings > Auth Tokens with project:releases and org:read |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Build-time only. Override the Sentry org/project used for the source-map upload (defaults: `garage-productions-no` / `visibility-os-web`). Ignored when `SENTRY_AUTH_TOKEN` is unset |
| `INDEXNOW_KEY` | Search-engine pings on blog publish. Any 8 to 128 character hex string. Served at `/indexnow-key.txt` for verification |
| `BLOG_AUTHOR_NAME`, `BLOG_AUTHOR_TITLE`, `BLOG_AUTHOR_URL` | Blog byline and BlogPosting `author`. Unset means the byline reads "Metrix editorial team" (an Organization) |
| `BLOG_REVIEWER_NAME` | Optional. Shows "Reviewed by" on posts and adds `reviewedBy` to the JSON-LD |
| `NEXT_PUBLIC_LEGAL_ENTITY`, `NEXT_PUBLIC_LEGAL_ADDRESS`, `NEXT_PUBLIC_GRIEVANCE_OFFICER`, `NEXT_PUBLIC_LEGAL_JURISDICTION` | Shown on legal pages and email footers |
| `NEXT_PUBLIC_LEGAL_EMAIL`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_BILLING_EMAIL`, `NEXT_PUBLIC_SECURITY_EMAIL` | Default to legal@/support@/billing@/security@visibilityos.ai |
| `WEB_SEARCH_MODE` | `on` or `off`. Default `off`. When `on`, every engine uses its official web search tool and answers carry sources. This raises the cost per answer, so switch it on only at cutover, after checking the Spend page |
| `ANALYSIS_PRIMARY` | Which provider runs the answer analysis (mentions, sentiment, sources): `claude` (default) or `gemini`. The other is the fallback |
| `GEO_RESTRICTION`, `GEO_ALLOWED_COUNTRIES` | Region gate. Default: India only. `GEO_RESTRICTION=off` disables |
| `TRUST_CF_IPCOUNTRY` | Set `1` only if the origin is reachable solely through Cloudflare. Otherwise `CF-IPCountry` is ignored (clients can forge it). The visitor IP comes from `X-Real-IP`, which nginx must overwrite (`proxy_set_header X-Real-IP $remote_addr`) |

## Scheduler
The daily job no longer runs checks. Nothing in the product runs on a timer: an AI run starts only when a customer clicks Run, and continues through `POST /api/runs/worker` (Bearer `CRON_SECRET`), which is called by the app itself, not by a schedule.
A GitHub Actions workflow (`.github/workflows/daily-run.yml`) or your own crontab may still call `POST https://visibilityos.ai/api/cron/run-checks` once a day with header `Authorization: Bearer $CRON_SECRET`. It only does housekeeping: subscription lapses, payment and trial emails, and re-analysis. It spends no provider money.

## Spend controls
Staff can set a monthly provider-spend cap and pause or resume all runs at `/<admin path>/spend`. Defaults come from the `app_settings` row `spend` (`{"monthly_cap_usd": 150, "paused": false}`). Alerts show at 50, 80 and 100 percent of the cap.

### Provider prepaid budgets
Providers (OpenAI, Anthropic, Google, Perplexity, xAI) expose no balance API, so budgets are tracked by us. At `/<admin path>/spend`, record each top-up: the total prepaid on the provider account, a low-balance warning percentage (default 20) and whether to stop calls when it is used up. Stored in `app_settings` key `provider_budgets` (no migration needed). Remaining = prepaid amount minus the cost of answers since the top-up was recorded (`provider_spend`, attributed by engine; analysis calls count against the answer's engine, so treat it as a close estimate and top up the record if the provider dashboard disagrees).

- **Stop switch on and budget used up:** new runs leave that engine out, and a run in progress drops that engine's remaining jobs without charging credits. Customers see a generic "engine temporarily unavailable" message, never the provider or the budget.
- **Alerts:** a branded email to `STAFF_NOTIFY_EMAIL` (or the first `STAFF_EMAILS`) when a provider moves into low or used up, once per change. State is kept in `app_settings` key `provider_health`, which also stores the last live test time and result per provider for the health cards on the Spend and Operations pages.
- No budget set for a provider means it is never blocked.

### GeoLite2 attribution
The region gate reads country from the bundled `geoip-country` (MaxMind GeoLite2) database, offline. MaxMind's licence requires the attribution line, which is shown in the site footer and on the privacy page.

## Supabase (dashboard)
Site URL and redirect allow-list are already set to the production domain plus localhost. Custom SMTP (Resend) is on.

## Security hardening
- **Deploy order:** apply `supabase/migrations/0051_security_hardening.sql` to the live database BEFORE deploying this build. The new build reads and writes `report_shares.expires_at`, which the migration adds. The migration is idempotent.
- **What 0051 changes:** report shares must reference a project of the same org and only owners or admins can create them (new shares expire after 90 days; older links keep working with no expiry); one free workspace per user is enforced by a trigger; only owners can create, change or remove owner rows and a client session cannot remove the last owner; `metrics_own_domains` and `metrics_allowed` are no longer callable by customers; the RLS helper functions are no longer callable by anonymous visitors.
- **Response headers** (set in `next.config.ts`): HSTS (`includeSubDomains`, 2 years), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and an enforced CSP limited to `frame-ancestors 'none'; base-uri 'self'; object-src 'none'`. A full script/connect/img allowlist is sent as `Content-Security-Policy-Report-Only` (it needs `'unsafe-inline'` until scripts move to nonces). `/reports/*` uses `Referrer-Policy: no-referrer`. If any host under the domain is served over plain HTTP, remove `includeSubDomains` first.
- **Reverse proxy:** nginx must overwrite (not append) `X-Real-IP` and `X-Forwarded-For`, and strip any inbound `CF-IPCountry` unless the origin is only reachable through Cloudflare.
- **Sentry:** events are scrubbed for emails, provider keys, JWTs and Bearer tokens in messages, breadcrumbs, `extra`, `contexts` and stack-frame variables.
- **Rate limiting:** if the database limiter errors, a per-process in-memory limiter takes over instead of failing open.
- **Dependencies:** `next` and `eslint-config-next` are pinned to 16.3.6 in `package.json`, `package-lock.json` (used by the server build) and `pnpm-lock.yaml` (CI). Remaining audit item: `ip-address` 6.x inside `geoip-country`, used only by its database update script, not at runtime.
- **CI:** workflows declare least-privilege `permissions`; `ci.yml` actions are pinned to commit SHAs.

## Dodo Payments (migration 0078)

Dodo Payments is the payment provider and merchant of record: it charges the customer, adds the right tax for
their location, and emails the invoice. Every paid plan is a Dodo **subscription** that renews automatically;
credit add-ons are one-time purchases. Razorpay is no longer used: its tables (`razorpay_orders`,
`razorpay_subscriptions`) are kept read-only so earlier payments still show in billing history and on the staff page.

| Variable | What it is |
| --- | --- |
| `DODO_PAYMENTS_API_KEY` | API key from the Dodo dashboard (Developer, API keys). Server only. |
| `DODO_PAYMENTS_WEBHOOK_SECRET` | Signing secret of the webhook endpoint (`whsec_...`). Server only. |
| `DODO_PAYMENTS_ENVIRONMENT` | `test_mode` (default, `test.dodopayments.com`) or `live_mode` (`live.dodopayments.com`). |
| `DODO_PRODUCT_STARTER_MONTHLY` ... `DODO_PRODUCT_ADVANCED_ANNUAL` | Product id of each plan and billing period: six **subscription** products. |
| `DODO_PRODUCT_ADDON_CREDITS_500`, `DODO_PRODUCT_ADDON_CREDITS_1500` | Product id of each credit add-on: **one-time** products. |

Until `DODO_PAYMENTS_API_KEY` is set the billing page keeps "Talk to us" buttons. A plan whose product id is missing
also shows "Talk to us". With no webhook secret the webhook rejects everything (fail closed); the checkout return page
still applies the payment.

**Dodo dashboard setup**
1. Create six subscription products (Starter, Pro, Advanced x monthly, annual) priced in USD to match
   `PLAN_DEFS` in `src/lib/billing/commercials.ts` ($49/$129/$299 a month, $490/$1,290/$2,990 a year), and two one-time
   products for +500 and +1,500 credits ($39, $99). Copy each product id into the env vars above.
2. Webhooks: add `${SITE_URL}/api/dodo/webhook` and copy its secret. Subscribe to `payment.succeeded`,
   `refund.succeeded`, every `dispute.*` event and every `subscription.*` event.
3. Enable plan changes (upgrade/downgrade) for subscriptions in the business settings if your account requires it.

**Behaviour to know**
- The price is whatever the Dodo product says; the browser only names a plan and period. Webhook bodies are never
  trusted: each event's payment or subscription is re-fetched from Dodo, and the account is found from the Dodo
  customer the app created for it (`billing_accounts.dodo_customer_id`). Applying is idempotent on the Dodo payment id,
  so the webhook and the return page can both deliver the same payment.
- Only the person who owns the billing account can pay, change plan or cancel.
- **Upgrade** (`change-plan`, `difference_immediately`): takes effect at once, the prorated difference is charged, the
  renewal date does not move. The running term is switched to the new plan and topped up to its credit allowance.
- **Downgrade** (`effective_at: next_billing_date`): nothing charged now; the renewal payment starts a term on the lower plan.
- Switching between monthly and annual on a running subscription goes through "Talk to us".
- Auto-renew off = `cancel_at_next_billing_date`; the paid period keeps running, then the plan lapses on the usual
  grace schedule. Deleting an account cancels its subscription first.
- An account with a term paid another way (staff-recorded or legacy Razorpay) can subscribe to the same plan and period;
  the first Dodo charge is deferred (trial days) to the day the current term ends.
- Refunds and disputes are never clawed back automatically: the payment is marked and the account is flagged
  "Needs billing review" for staff. Staff can paste a Dodo payment id on the organisation's Billing tab to reconcile it.

**Before going live.** Use test mode first: buy a plan with Dodo's test card, check the term and credits on /billing,
upgrade and downgrade, replay a webhook from the dashboard and confirm nothing changes twice. Apply migration
`0078_dodo_payments.sql` before deploying the build.

## Billing cycles and credits (migration 0062)
Credits belong to a **billing cycle anchored to the paid term**, not to the calendar month.
- **Terms.** Every paid term is a row in `subscription_terms` (plan, months, start, end, source, order reference). Razorpay
  and staff-recorded payments both extend coverage through one SQL function, `subscription_apply_term`, so the term,
  `orgs.paid_through` and the credit grant cannot disagree. Overlapping terms are rejected by the database.
- **Cycles.** A monthly term is one cycle. An annual term is 12 monthly cycles, each starting `term_start + n months`
  computed from the anchor (31 Jan, 28/29 Feb, 31 Mar). The allowance for a cycle is created lazily, only while a live
  term covers today, so nothing is ever back-filled. In grace or after a lapse no new allowance is issued, but unused
  credits stay usable. Early renewal starts the day the old term ends. A late renewal starts on the payment date.
- **Add-on credits** (`credit_ledger.kind = 'addon'`) expire 12 months after purchase, are spent after the monthly
  allowance (soonest expiry first) and are never spent once expired. Staff can also grant an add-on with an expiry.
- **Refunds and disputes** on legacy Razorpay orders reverse the unused part of an order's credits and void its term. Dodo refunds and disputes flag the account for staff instead (see Dodo Payments above).
- **Mid-term plan changes** go through Dodo (see Dodo Payments above); `subscription_apply_term` itself still refuses them (`mid_term_change`).
- **Audit.** The staff Spend page lists any credits granted without a term to pay for them (`credits_audit()`); it should
  always say "No drift found".
- **Refund then buy again (fixed in 0062 before it shipped).** A refund voids its term but leaves `orgs.paid_through`
  alone (staff decide the plan). Renewal is worked out from LIVE terms only, so a repurchase after a refund starts today
  instead of at the stale date. If the repurchase lands in the same cycle as the reversed grant, `credits_ensure_grant`
  restores the allowance up to ONE full grant (counting reversals), so credits issued for a cycle never exceed what was paid.
- **A hold made before a cycle boundary that settles after it** is charged to the cycle the hold was made in but never
  below zero of that cycle. What that cycle cannot cover comes from the current cycle, then add-ons, and only an overrun
  beyond everything spendable goes negative (in the current cycle).
- **A refund while a run holds credits** reverses only what is settled today (never negative) and flags the workspace
  ("re-check the balance after it finishes"). An annual order reverses only the grant of the cycle running now.
- **Apply order on live.** Apply migration `0062_billing_cycles.sql` BEFORE the build that reads `credits_breakdown`, and
  after `0055`, `0056`. It backfills a term for every org already on a managed subscription (monthly: the month before
  `paid_through`; annual: the months paid so far, at most 12), then creates the current cycle's grant. An org that already
  had this calendar month's allowance keeps its exact balance: its rows move onto the new cycle start instead of being
  granted again. Test files: `supabase/tests/billing_cycles.sql` (assertions) and `billing_cycles_concurrency.sh`
  (parallel sessions). Run them on a local database only.

## Free extras (entity facts, logos, autocomplete ideas)
- **Migration:** apply `supabase/migrations/0057_free_extras.sql` before deploying. It adds `entity_lookups` (members can read their own brands' rows; only the server writes) and `suggest_cache` (server only). It is idempotent. The Entity Clarity page reads `entity_lookups`, so it needs the table.
- **Wikipedia and Wikidata facts:** on the Entity Clarity page, "Check now" makes one server-side lookup to `en.wikipedia.org` and `www.wikidata.org` (fixed hosts, no redirects, 4 second timeout, `Haylow/1.0` user agent) and caches the result for 7 days. Only the brand name is sent. Ten lookups per user per hour. No key needed. A match is only a candidate for the customer to verify.
- **Logos:** brand, competitor and cited-domain logos are loaded by the visitor's browser from Google's favicon service (`www.google.com/s2/favicons`) with `referrerPolicy="no-referrer"` and a letter avatar fallback. The privacy page says so. The Report-Only CSP already allows `https:` images.
- **`GOOGLE_SUGGEST` (default off):** set `GOOGLE_SUGGEST=on` to let the prompt suggestion panel use Google's autocomplete phrases as idea seeds. **Risk:** this is the unofficial, undocumented `suggestqueries.google.com` endpoint. It has no key, no SLA and no published terms for automated use, so Google may throttle, change or block it, and its use may be outside Google's terms. It is therefore off by default, server side only, cached for 14 days in `suggest_cache`, capped at 30 outbound lookups a minute across all customers, and the results are only seeds that the generator rewrites and validates. Leave it off if that risk is not acceptable.

## Search Console export (CSV upload, migration 0058)

Customers can upload their Search Console "Queries" export (Performance > Export > CSV) on the Add prompts page. The app keeps the top queries (text, clicks, impressions, position; up to 500) to suggest prompts and to fill the "Search Console demand" column. **No Google account is connected and no Google API is called**, so there is nothing to configure and no Google verification is needed. Google OAuth, GA4 and the Search Console API were removed from the app on purpose; "Sign in with Google" for login is a separate feature and is unchanged.

- Migration: `0058_gsc_csv_queries.sql` (table `gsc_queries`, members read their own brands, writes are service-role only).
- Limits: 2 MB, 5,000 rows, formula-leading text dropped, 10 uploads per user per hour.
- Retention: rolling 90 days. Schedule this from the housekeeping job or a scheduled SQL job:

```sql
select gsc_queries_cleanup();
```

Customers can delete their uploaded queries at any time from the same page.

## AI crawler analytics (log upload, migrations 0061 and 0064)

Paid plans can upload a web server or CDN access log on the project's **AI crawlers** page. The app reads the file once as a stream and keeps only counts per day, crawler, page path and response class (2xx to 5xx). It never stores IP addresses, referrers, query strings or the file itself, and crawlers are matched by user-agent name only (every hit is "unverified"). No third-party API is involved.

- Migration: `0061_bot_logs.sql` (tables `bot_log_uploads` and `bot_hits_daily`, RPC `metrics_bot_summary`). Members read their own brands; writes are service-role only after the route's checks.
- Route: `POST /api/bot-logs/upload?orgId=&projectId=&filename=` with the raw file as the body (a Route Handler, because Server Actions stop at 1 MB). It needs a signed-in member, a paid plan, and is limited to 30 uploads per user per hour (every attempt counts, so a month of daily logs fits).
- Limits: 25 MB upload (a `.gz` is unpacked as a stream with a 100 MB ceiling against zip bombs), 4 KB per line (longer lines are skipped and reported), 60 seconds of processing enforced with a timer (a body that stops sending is cut off too), at most 5,000 distinct paths, 200,000 distinct aggregate keys and 100,000 stored rows per upload (the rest are grouped as `(other)`). Lines dated more than 400 days back or more than a day ahead are ignored and reported, so a forged date cannot move the summary window. Formats: nginx and Apache common/combined, Cloudflare Logpush (NDJSON or CSV), Vercel and other JSON lines, CSV with path, user agent, status and time columns.
- **Body size limits.** `next.config.ts` sets `experimental.proxyClientMaxBodySize` to `26mb`: Next buffers a request body for `proxy.ts` up to that size and truncates beyond it, so it must exceed the 25 MB cap or an oversize file would be cut short instead of refused. In front of the app, allow 26 MB on this one path: `deploy/nginx.conf` has a `location = /api/bot-logs/upload` block with `client_max_body_size 26m` (on the cPanel server, add the same to the nginx include for the domain and check Apache's `LimitRequestBody` is not lower).
- **Storage semantics (migration `0064_botlog_uploads_hash.sql`).** The SHA-256 of the decompressed log is stored per upload and is unique per project: the exact same file uploaded again is refused with a friendly message (HTTP 409, `duplicate`). Different files simply **add**, so two web servers, rotated logs, or a few stray lines from a neighbouring day never wipe anything (the earlier "replace overlapping days" rule did, and two uploads racing could delete each other). The upload row and its counts are written by one function, `bot_logs_save_upload`, in one transaction under a per-project advisory lock; it is service-role only and checks that the project belongs to the org the route authorised.
- Paths are redacted before counting: emails, UUIDs, long hex or base64 tokens and `;jsessionid=` style path parameters become `:redacted`, and query strings are already dropped. Long slugs made of words are left alone.
- Vercel log drains (request under `proxy`, `userAgent` as an array) are parsed. `metrics_bot_summary` now returns `crawled_paths` as `{path, hits}` (up to 500) for the crawl-vs-cite panel and reports the `(other)` bucket as `other_hits` instead of listing it as a page.
- Retention: rolling 90 days. Schedule these from the housekeeping job (or a scheduled SQL job):

```sql
select bot_logs_cleanup();
select gsc_queries_cleanup();
```

Customers can delete any upload (and its counts) at any time from the same page.

## Team invitations (migration 0060)

- Apply `supabase/migrations/0060_team_invites.sql` before deploying the build that contains Settings > Team.
- Invitations need a paid plan (`orgs.plan <> 'trial'`); the database enforces it, not just the UI.
- Links are `${SITE_URL}/invite/<token>`. Only a SHA-256 of the token is stored, links expire after 7 days, are single use, and only work for the invited address once that account has a confirmed email.
- The migration removes the old client-side `org_members` insert policy: people join a workspace only by accepting an invitation (or through workspace creation and staff tools).
- Email uses the branded template (`sendTeamInviteEmail`), so `RESEND_API_KEY` and `EMAIL_FROM` must be set for invitations to reach anyone.

## Reports, exports and share links

- CSV exports, share links, email-a-link and the print report require a paid plan (`reportsAllowed` in `src/lib/reports/plan-gate.ts`). The account-level JSON data export at `/api/export/<orgId>` is a data-access right and stays available to owners and admins on every plan.
- The public share page never triggers AI generation: it shows analyses already stored. Signed-in members can refresh them, inside the hourly limit and the monthly spend cap.

## Security review fixes (migration 0063)

Apply **`0062_billing_cycles.sql` first, then `0063_audit_fixes.sql`**, both before the build. (Then **`0064_botlog_uploads_hash.sql`**, which comes from the readiness and bot-log fixes; it does not depend on `0063`, so the order between those two is free.) Nothing here is applied to the live database yet.
- **Trial credits are deny-by-default (F2).** `orgs.trial_credits_blocked` now defaults to `true`, so a workspace inserted
  any other way than the app's `createOrg` (for example straight through the REST API) starts with zero credits. Only the
  trial guard (`src/server/billing/trial-guard.ts`, service role) turns the flag off when it allows a grant, and `credits_ensure_grant`
  restores the allowance if the org was checked while still blocked. Existing rows keep their current value, so nobody loses
  credits. Staff-created trial workspaces (`src/app/(staff)/staff/billing/actions.ts`) set the flag to `false` explicitly.
  If the database is unreachable when the guard runs, the workspace stays blocked and staff can use "Restore trial credits".
- **Only owners delete a workspace (F3).** The delete policy is owner-only and the UI hides the button for admins. Before a
  workspace is deleted, its Razorpay orders, payments, terms and a credit summary are copied to
  `deleted_org_billing_archive` (service role only, kept 8 years for GST; `retain_until` is set on every row). Empty trial
  workspaces leave no row. Account deletion (service role) archives the same way.
- **A membership cannot be moved from a browser (F7).** Customers can update only `org_members.role`; a trigger refuses any
  change to `user_id` or `org_id` for a signed-in session. The owner rules from 0051 are unchanged.
- **Share links need a paid plan in the database too (F16).** A trial workspace can still REVOKE a link it made earlier but
  cannot create or re-activate one (`org_is_paid()`).
- **Webhook (F10).** A database error while marking an order failed or refunded now returns 500 so Razorpay retries.
  Partial refunds are added up (the webhook lists the payment's refunds) and the order is marked refunded once they reach the
  full amount; a partial refund puts the workspace in the staff review list with the figures.
- **Sentry (F6).** `/invite/<token>` and `/reports/<token>` are redacted in error events, transactions, spans, breadcrumbs
  and the Referer header.
- **Fail-open behaviours that are by design (F14).** These keep customers working when a safety check itself breaks:
  the monthly spend cap reads as zero spend if the `provider_spend` call fails, the per-provider budget check allows the
  call, and the trial guard lets a legitimate trial through when only its checks (not the database) fail. They are logged.
  Watch the logs for `provider_spend`, `trial guard failed` and `could not unblock`.
- **Set `TRIAL_HASH_SALT` explicitly** (any long random string). If it is unset the hash falls back to the service-role key,
  and rotating that key would reset every stored trial identity hash, so people could claim a second free trial.
- **`TRIAL_MAX_PER_IP`** (default 20): free trials allowed per IP address in 24 hours. Kept high because Indian mobile
  and broadband carriers share one public IP across many customers; the per-email check is the main guard.
- **Tests:** `supabase/tests/audit_fixes.sql` (run from the repo root on a local database) plus the extended
  `billing_cycles.sql`; `tests/static-guards.test.ts` fails if a staff page lacks `requireStaffPage()` or a CSV export
  bypasses `csvEscape`.

## AI readiness checker hardening

- The checker (public tool and the per-project screen) reads only the first 300 KB of a page with a single linear pass (`parseHtml`), so no page can make the server spend quadratic time; a longer page is flagged as truncated in the report.
- robots.txt is evaluated per RFC 9309: longest matching Allow or Disallow wins (ties allow), `*` and `$` wildcards work, Crawl-delay or Sitemap lines between User-agent lines do not split a group, `GPTBot/1.0` counts as `GPTBot`, and a crawler is "partly blocked" when a content section (for example `/blog`) is disallowed. A robots.txt that answers 5xx or 429 is reported as a server error (crawlers may treat the whole site as off limits); 4xx means no rules.
- llms.txt must look like markdown and robots.txt must contain a directive, so a "Not Found" body served with status 200 no longer counts as either file.
- A bot-protection challenge (Cloudflare and similar) is reported as "we could not read this site because it blocks automated checks" with no score and no grade, and is never stored in the score history.
- robots.txt, llms.txt and the sitemap get the same http fallback as the homepage.
- The crawler list is the union of the log analytics bots (`src/lib/botlogs/bots.ts`) and the robots-only tokens (`Google-Extended`, `Applebot-Extended`), so both features always cover the same crawlers.
- "Blocked" (a non-public address) and "unreachable" now read the same to the caller, and `::/96`, `::ffff:0:0:0/96` and `64:ff9b:1::/48` are blocked as well. Stored detail text is clipped to 200 characters.


## Analytics events (GA4)

Browser events (only after the visitor accepts analytics cookies): `view_pricing`, `sign_up`, `signup_confirmed`, `login`,
`begin_checkout` (plan, cycle, value), `checkout_return`, `plan_change_click`, `cancel_intent`, `auto_renew_on`, `run_started`,
`cta_click`. Login and OAuth sign-up are handed from the server through a 2-minute `hl_ev` cookie.

Server events, sent from the Dodo webhook through the GA4 Measurement Protocol (needs `GA_API_SECRET`): `purchase`
(`payment_type`: new_subscription, renewal, plan_change, addon; `transaction_id` is the Dodo payment id, so GA de-duplicates),
`refund`, `payment_dispute`, `payment_failed` (renewal on hold or failed), `subscription_cancelled`, `subscription_expired`,
`plan_change`. For the subscription events `value` is the monthly recurring revenue at stake, so it is the "billing drop" number.

How a server event is tied to a campaign: at checkout the app copies the visitor's `_ga` client id, session id and first-touch
campaign (`hl_attr` cookie: utm_*, gclid, fbclid, referrer) into the Dodo checkout metadata (`ga_cid`, `ga_sid`, `at`). No consent
means no `_ga` cookie, so nothing is copied and nothing is sent; the same facts are always in `dodo_payments`.

In GA4: mark `purchase`, `sign_up`, `begin_checkout` as key events; register `payment_type`, `plan`, `billing_cycle`,
`campaign_source`, `campaign_medium`, `campaign_campaign`, `subscription_status` as custom dimensions; link Google Ads for ad conversions.
