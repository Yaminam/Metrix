# MentionIndex

**Be seen. Be considered.**

AI search visibility for brands. MentionIndex tracks how often ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand, where you rank inside those answers, how you are described, and which sources the assistants cited.

Search is moving from a list of links to a single generated answer. When someone asks an assistant for the best product in a category, one brand gets named first and the rest are invisible. Traditional rank trackers cannot see any of it.

---

## What it tracks

| Metric | What it means |
| --- | --- |
| **Visibility score** | Share of tracked answers that mention your brand in the selected window |
| **Detection rate** | Checks where your brand was found at all |
| **Position** | Where you rank among the brands named, per answer and per engine |
| **Share of voice** | Your portion of all brand mentions, against tracked competitors |
| **Citations** | Every source URL each assistant used, ranked by domain |
| **Sentiment** | How you are described, not just whether you were named |
| **Query fan-out** | The follow-up questions an answer branches into |
| **Recommendations** | Prompts where a competitor wins and you are absent, ranked by gap |

Every number opens onto the exact prompt and full response behind it. Checks go through each provider's **official API**. Nothing is scraped from the chat apps.

## How it works

1. **Add a domain.** The homepage is read (best effort) and Gemini drafts a brand profile: name, category, description, market, language and aliases. Competitors are discovered at the same time.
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

Every check records which model answered. Mapping lives in `src/lib/engines/model-tiers.ts`.

## Plans

| Plan | Price / mo | Brands | Prompts | Engines per brand |
| --- | --- | --- | --- | --- |
| Trial | Free | 1 | 5 | 1 (Gemini or ChatGPT) |
| Starter | $49 | 1 | 50 | 3 |
| Pro | $129 | 2 | 150 | 3 |
| Advanced | $299 | 5 | 350 | 5 |

The `plan_limits` table is the source of truth. The app enforces it and the pricing section on the landing page reads from it.

## Tech stack

- **Next.js 16.3** (App Router, Server Components, Server Actions, Turbopack)
- **React 19.2** and **TypeScript**
- **Supabase** for Postgres, Auth and row-level security
- **Tailwind CSS v4** with Base UI primitives
- **Framer Motion** for the marketing site
- Official SDKs and REST APIs for OpenAI, Google Gemini, Anthropic, Perplexity and xAI

Multi-tenant by organisation and project, with RLS on every table.

## Project structure

```
src/
  app/
    page.tsx                 Landing page
    product/[slug]/          Product pages (6)
    platforms/[slug]/        Per-engine pages (5)
    blog/                    Blog index and posts
    orgs/[orgId]/            Authenticated app: projects, dashboard, billing
    api/cron/run-checks/     Scheduler endpoint (see below)
    sitemap.ts, robots.ts
  components/
    dashboard/               App views and charts
    landing/                 Marketing site sections
    onboarding/              Brand setup wizard
  lib/
    engines/                 One connector per engine, extraction, fan-out, model tiers
    metrics/                 Visibility, share of voice, prompts and comparison queries
    onboarding/              Site scrape and AI-drafted brand profile
    opportunities/           Gap analysis and evidence
    reports/                 PDF and CSV report builders
    supabase/                Server, browser and service-role clients
    seo.ts                   Shared schema.org graph for public pages
supabase/migrations/         Database schema, RLS policies and SQL functions
scripts/dummy-data/          Seed and clean up sample data for UI work
```

## Getting started

### Prerequisites

- Node.js 20.9 or newer
- pnpm
- A Supabase project
- API keys for the engines you want to run

### 1. Install

```bash
pnpm install
```

### 2. Configure environment

```bash
cp .env.local.example .env.local
```

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key, used by the scheduler endpoint |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for auth redirects, metadata, sitemap and structured data |
| `OPENAI_API_KEY` | ChatGPT checks |
| `GOOGLE_API_KEY` | Gemini checks and onboarding drafts |
| `ANTHROPIC_API_KEY` | Claude checks |
| `PERPLEXITY_API_KEY` | Perplexity checks |
| `XAI_API_KEY` | Grok checks |
| `CRON_SECRET` | Bearer token the scheduler endpoint requires |

> **Before deploying:** set `NEXT_PUBLIC_SITE_URL` to the production domain. Canonical URLs, Open Graph tags, the sitemap and JSON-LD are all built from it.

### 3. Apply the database migrations

Run the files in `supabase/migrations/` in filename order, either in the Supabase SQL editor or with the Supabase CLI against a linked project. Two files share the `0017_` prefix; apply them alphabetically.

### 4. Run

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | Run ESLint |

## Scheduled checks

Checks currently run on demand from the dashboard. `POST /api/cron/run-checks` runs every project and is ready for a scheduler, but no trigger is wired up yet. Once deployed, call it from any cron source:

```bash
curl -X POST https://your-domain/api/cron/run-checks \
  -H "Authorization: Bearer $CRON_SECRET"
```

## SEO, AEO and GEO

The public site is built to be read and quoted by search engines and AI assistants:

- One connected schema.org graph (Organization, WebSite, SoftwareApplication) referenced by `@id` from every page
- `WebPage`, `BreadcrumbList` and `FAQPage` on every product and platform page, `BlogPosting` on every article
- A visible answer-first block on each inner page, mirrored into JSON-LD as `abstract`
- FAQ answers rendered in the served HTML, not only when expanded
- `robots.txt` with explicit rules for AI crawlers, plus a generated `sitemap.xml`

## Sample data

`scripts/dummy-data/` seeds a project with sample checks for UI work and records what it inserted in a manifest, so the cleanup script removes exactly those rows and restores the original project settings.

## License

Proprietary. All rights reserved.
