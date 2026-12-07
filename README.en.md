<div align="center">

<img src="src/app/icon.svg" width="72" alt="Metrix app icon" />

# metrix

### See how AI sees your brand.

**AI visibility analytics.** Metrix tracks how often ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand,<br/>where you rank inside those answers, how you're described, and which sources the assistants cited.

![Next.js](https://img.shields.io/badge/Next.js-16.3-171A1F?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.2-171A1F?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-171A1F?logo=typescript&logoColor=3178C6)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-171A1F?logo=tailwindcss&logoColor=38BDF8)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-171A1F?logo=supabase&logoColor=3ECF8E)
![Tests](https://img.shields.io/badge/tests-1174%20passing-F05A36)

<img src="docs/screenshots/landing-hero.png" alt="Metrix landing page hero: See how AI sees your brand." width="100%" />

*Marwari version:* [README.md](README.md)

</div>

---

## Why Metrix

Search is moving from a list of links to a single generated answer. When someone asks an assistant for the best product in a category, one brand is named first and the rest are invisible. Traditional rank trackers can't see any of it.

Metrix asks the real questions your buyers ask, through each provider's **official API** (nothing is scraped), and stores the exact prompt and full answer behind every number.

| Metric | What it means |
| --- | --- |
| **Visibility score** | Share of tracked answers that mention your brand in the selected window |
| **Position** | Where you rank among the brands named, per answer and per engine |
| **Share of voice** | Your portion of all brand mentions, against tracked competitors |
| **Citations** | Every source URL each assistant used, ranked by domain |
| **Sentiment** | How you're described, not just whether you were named |
| **Query fan-out** | The searches a grounded assistant runs before answering |
| **Recommendations** | Prompts where a competitor wins and you're absent, ranked by gap |

## A tour

<table>
<tr>
<td width="50%"><img src="docs/screenshots/dashboard-light.png" alt="Overview dashboard, light theme" /><p align="center"><sub><b>Overview</b>: visibility, rank, share of voice, sentiment and what changed</sub></p></td>
<td width="50%"><img src="docs/screenshots/dashboard-dark.png" alt="Overview dashboard, dark theme" /><p align="center"><sub><b>Dark theme</b>: same tokens, tuned for long sessions</sub></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/share-of-voice.png" alt="Share of voice view" /><p align="center"><sub><b>Share of voice</b>: you in Orange, competitors in Slate</sub></p></td>
<td><img src="docs/screenshots/report.png" alt="Branded PDF report" /><p align="center"><sub><b>Reports</b>: print-ready PDF with an Ink cover, white-label ready</sub></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/landing-story.png" alt="Landing page: Follow one AI answer" /><p align="center"><sub><b>Landing</b>: “Follow one AI answer”, a scroll-driven story</sub></p></td>
<td><img src="docs/screenshots/landing-faq-cta.png" alt="Landing page FAQ and trial call to action" /><p align="center"><sub><b>Landing</b>: agency FAQ and the first-check CTA</sub></p></td>
</tr>
<tr>
<td><img src="docs/screenshots/pricing.png" alt="Pricing page" /><p align="center"><sub><b>Pricing</b>: live from <code>plan_limits</code></sub></p></td>
<td><img src="docs/screenshots/login.png" alt="Login page" /><p align="center"><sub><b>Auth</b>: “Your next customer is asking AI.”</sub></p></td>
</tr>
</table>

<p align="center">
<img src="docs/screenshots/landing-mobile.png" alt="Landing page on a phone" width="260" />
&nbsp;&nbsp;
<img src="docs/screenshots/email.png" alt="Transactional email" width="300" />
</p>
<p align="center"><sub>Mobile landing with the folding glass menu · transactional email template</sub></p>

## Brand

<img src="docs/screenshots/brand-identity.jpg" alt="Metrix identity sheet: logo, palette, typography and applications" width="100%" />

| | Ink | Orange | White | Cloud | Slate |
| --- | --- | --- | --- | --- | --- |
| **Hex** | `#171A1F` | `#F05A36` | `#FFFFFF` | `#F3F4F6` | `#68717D` |
| **Token** | `ink`, `text` | `signal` | `paper` | `canvas` | `text-faint` |
| **Use** | type, primary buttons, dark bands | the single accent | cards | app background | secondary text |

**Type:** Manrope for headlines and the wordmark (`font-display`), Inter for the interface (`font-sans`), Baskervville for editorial moments like the landing hero and quoted buyer questions (`font-serif`).
Every colour lives as a token in [`src/app/globals.css`](src/app/globals.css), so light and dark themes come from one place. The mark is in [`src/components/brand/logo.tsx`](src/components/brand/logo.tsx).

<img src="docs/screenshots/og-card.png" alt="Social share card: Your next customer is asking AI." width="100%" />

## Architecture

```
src/
├─ app/                 Routes only. URLs are unchanged by the groups.
│  ├─ (marketing)/      /, pricing, product, platforms, compare, tools, legal…
│  ├─ (auth)/           login, signup, password reset, invites, terms
│  ├─ (workspace)/      the signed-in app: /orgs/**, dashboard, billing, account
│  ├─ (portal)/         client portal and shared report links
│  ├─ (staff)/          control panel (served under ADMIN_PATH) and its login
│  ├─ (feeds)/          llms.txt, llms-full.txt, feed.xml, ai/*.json
│  ├─ api/              route handlers: cron, webhooks, public API, MCP
│  └─ blog/             stays at the root (its OG images need stable URLs)
├─ features/<feature>/  UI owned by one product area
│  └─ components/       workspace shell, dashboard, runs, settings, marketing, auth, billing, reports, staff…
├─ components/          shared UI: ui (shadcn + app kit), brand, charts, theme, analytics
├─ server/<domain>/     server-only: engines, runs, analysis, billing/Dodo, supabase clients, email, integrations
├─ lib/                 browser-safe logic: metrics, run rules, billing maths, utilities
├─ config/              leaf configuration: site, engine registry, countries, legal entity
├─ content/             marketing, blog, compare and legal copy
└─ hooks/ · types/ · assets/
supabase/migrations/    schema, RLS policies and SQL functions
tests/                  Vitest suites, including architecture boundary checks
```

Imports only point downward: `app → features → components / server → lib / config / content`.
[`tests/architecture.test.ts`](tests/architecture.test.ts) fails CI if a client component imports server code, if `lib` reaches into UI or the server, or if shared components depend on a feature.
Read [`docs/architecture.md`](docs/architecture.md) before adding a file.

## How it works

1. **Add a domain.** The homepage is read (best effort) and an AI-drafted brand profile is created: name, category, description, market, language and aliases. Competitors are discovered at the same time.
2. **Pick the questions.** Prompts are suggested from templates, phrased for the market you choose (16 supported).
3. **Choose engines.** Up to five assistants, with the model tier set by plan.
4. **Run checks.** Each prompt runs against each engine. Mentions, position, sentiment, competitors and citations are extracted and stored with the raw answer.
5. **Read the dashboard.** Overview, visibility, share of voice, citations, prompts, competitors, fan-out, recommendations, run history and reports.

## Engines and models

| Engine | Trial / Starter | Pro / Advanced |
| --- | --- | --- |
| ChatGPT (OpenAI) | `gpt-4o-mini` | `gpt-4o` |
| Gemini (Google) | `gemini-flash-lite-latest` | `gemini-flash-latest` |
| Claude (Anthropic) | `claude-haiku-4-5` | `claude-sonnet-5` |
| Perplexity | `sonar` | `sonar-pro` |
| Grok (xAI) | `grok-3-mini` | `grok-3` |

Every check records which model answered. The mapping lives in [`src/lib/engines/model-tiers.ts`](src/lib/engines/model-tiers.ts); the connectors live in [`src/server/engines/`](src/server/engines).

## Getting started

**Prerequisites:** Node.js 22 (see `.nvmrc`), pnpm, a Supabase project, and API keys for the engines you want to run.

```bash
pnpm install
cp .env.local.example .env.local   # fill in the values below
pnpm dev                           # http://localhost:3000
```

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project (the app refuses any project other than the pinned one) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for privileged jobs |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for auth redirects, metadata, sitemap and JSON-LD |
| `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`, `PERPLEXITY_API_KEY`, `XAI_API_KEY` | Engine checks |
| `CRON_SECRET` | Bearer token for the scheduler and worker endpoints |

The full list (billing, email, analytics, Search Console, staff panel) is in [`.env.local.example`](.env.local.example) and [`docs/deploy-env.md`](docs/deploy-env.md).
Apply `supabase/migrations/` in filename order (two files share the `0017_` prefix; apply them alphabetically).

| Command | Description |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm build` / `pnpm start` | Production build / serve it |
| `pnpm check` | Lint, generate route types, typecheck and test, the same gates as CI |
| `pnpm test` / `pnpm test:watch` | Vitest |

### Design previews without a database

In development, `/reports/dev-preview/*` renders real screens with fictional sample data ("Northwind Running"): `app?view=overview|visibility|sov|citations|prompts|runs` (add `&dark=1`), `report`, `email`, `launchpad`. These routes return 404 in production.

## SEO, AEO and GEO

The public site is built to be read and quoted by search engines and AI assistants: one connected schema.org graph referenced by `@id` from every page, `FAQPage`, `BreadcrumbList` and `BlogPosting` where they apply, FAQ answers rendered in the served HTML, `llms.txt` / `llms-full.txt`, and `robots.txt` with explicit rules for AI crawlers.

## License

Proprietary. All rights reserved.
