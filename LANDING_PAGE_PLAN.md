# MentionIndex — Product Brief & Landing Page Plan

> Planning document for the new marketing landing page. Nothing here is built yet.
> Everything about the product below is taken from the current codebase and database, so the page can make claims we can actually back up.

---

## Table of contents

1. [Product at a glance](#1-product-at-a-glance)
2. [Who it's for](#2-who-its-for)
3. [How it works (user journey)](#3-how-it-works-user-journey)
4. [Full feature inventory](#4-full-feature-inventory)
5. [AI engines & models](#5-ai-engines--models)
6. [Plans & pricing (actual values)](#6-plans--pricing-actual-values)
7. [Truth guardrails for marketing copy](#7-truth-guardrails-for-marketing-copy)
8. [Brand identity](#8-brand-identity)
9. [Brand colours (full token reference)](#9-brand-colours-full-token-reference)
10. [Landing page — strategy](#10-landing-page--strategy)
11. [Landing page — section-by-section plan](#11-landing-page--section-by-section-plan)
12. [Design system for the landing page](#12-design-system-for-the-landing-page)
13. [Existing landing components (reuse / replace)](#13-existing-landing-components-reuse--replace)
14. [Assets checklist](#14-assets-checklist)
15. [Open questions for the team](#15-open-questions-for-the-team)

---

## 1. Product at a glance

| | |
|---|---|
| **Name** | MentionIndex |
| **Category** | AI search visibility / GEO (Generative Engine Optimization) analytics |
| **One-liner** | See how often AI assistants mention your brand — and what to do about it. |
| **Brand line** | *Be seen. Be considered.* |
| **Secondary line** | *Your brand. Through the lens of AI.* |
| **Hero line (from identity)** | *See where you stand.* — Understand your brand's presence in AI search. |

**The problem it solves.** People increasingly ask ChatGPT, Gemini, Claude, Perplexity and Grok "what's the best X?" instead of searching Google. Traditional SEO tools don't show whether a brand is named in those answers, where it ranks, what the tone is, which sources the AI trusted, or which competitor it recommended instead.

**What MentionIndex does.** It runs the real questions a brand's customers ask against the **official APIs** of 5 AI engines, then measures:

- whether the brand was mentioned (visibility / detection rate),
- its position in the answer (ranking),
- sentiment,
- which sources/domains were cited,
- which competitors were mentioned,

…and turns that into dashboards, competitor share of voice, citation intelligence, prioritized opportunities, engine-specific recommendations and exportable reports.

**Core differentiator:** *Real, direct AI engine APIs only — no scraping, no approximations.* Every check stores the exact prompt and the exact response, so every number is auditable.

---

## 2. Who it's for

| Audience | Why they care | What to show them |
|---|---|---|
| **Marketing / SEO agencies** (primary — plans are written for agencies) | Need to prove AI-search visibility to clients, manage several brands, deliver reports | Workspaces, multiple brands, branded PDF + CSV reports, competitor comparison |
| **In-house brand & growth teams** | Want to know if AI recommends them or a competitor | Share of voice, opportunities, recommendations |
| **SEO / content leads** | Need to know which content & sources move AI answers | Citations leaderboard, Query Fan-Out, per-engine tips |
| **Founders of challenger brands** | Want to get into "best X" AI answers | Visibility score, gap analysis, quick onboarding |

---

## 3. How it works (user journey)

This is the real flow in the app today — ideal for a "How it works" section.

1. **Create a workspace** — e.g. an agency or company workspace (owner/admin roles).
2. **Add a brand by its domain** — MentionIndex reads the website and **AI-drafts a brand profile** (company name, category, aliases, market) and **auto-discovers competitors** with their domains and descriptions.
3. **Pick prompts** — choose from AI-suggested, market-localized questions (e.g. "best sportswear brands in the United States") grouped by intent: Recommendation, Comparison, Alternatives, Best-of lists, Buying guide, Pricing, Use case, Reputation.
4. **Choose AI engines** — ChatGPT, Gemini, Claude, Perplexity, Grok (plan-dependent).
5. **First check runs** — live per-engine progress, then results.
6. **Monitor & act** — dashboards, opportunities, recommendations, reports. Re-run any time with **Run check now**.

Setup can be paused and resumed ("Continue setup"), and any brand can be re-opened in the setup wizard later.

---

## 4. Full feature inventory

### 4.1 Workspace & account
- Email sign-up / login, light + dark theme (system-aware).
- **Workspaces** (organisations) with owner / admin / member roles; switch workspaces from the top bar.
- **Multiple brands per workspace** (plan-limited); brand switcher keeps you on the same page when switching.
- **⌘K command palette** — jump to any page, brand or workspace.
- Collapsible sidebar with tree navigation; per-brand favicon, trial status and upgrade shortcut.

### 4.2 Overview (brand dashboard)
- Brand header with domain, tracked prompts, market, last-checked time; **Run check now**; **Preview with sample data**.
- Status cards: last checked (recent run bars + trend), check frequency, tracked prompts (engine logos), brand status (visibility meter).
- **Visibility by AI platform** chart (total or per-engine lines).
- Top performing platforms, **sentiment donut**, **position distribution** (#1, #2–3, #4–10, #11+).
- Next steps, **recent run history**, top opportunities.
- Key metrics grid (visibility score, detection rate, top-3 rate, share of voice, positive sentiment, etc.), share of voice list, top citations, tracked prompts table.

### 4.3 Visibility
- Overall visibility % with **change vs previous period**, average position (lower is better), checks analyzed.
- **Visibility over time** chart — each engine in its brand colour, filterable; 7 / 30 / 90-day windows.
- Visibility by AI engine (ranked cards with mention counts and deltas).
- **Visibility by prompt** table — visibility, avg position, sentiment, mentions; sort, search, row actions.

### 4.4 Share of Voice
- Your share of voice % vs previous period.
- Share-of-voice trend (you vs each competitor).
- Leaderboard with brand logos; brand mentions table with mention rate, sample size, sparkline trend and change.
- "Where you're losing ground" — prompts where a competitor beats you.

### 4.5 Citations
- **Your domain's share of citations** (with domain aliases counted as yours) and change vs previous period.
- Citation leaderboard (top domains AI engines cite) + full source table.
- Recent citations: page title, URL, the prompt it answered, and which engine cited it.

### 4.6 Run History
- Every run grouped by day; filters by engine, status and date; search.
- Per-run status (completed / partial / failed), engines used, prompts, results.
- Expand a run to see **each engine's full raw response**, with your brand and competitors **highlighted**, citations and competitor mentions.
- Select runs → **export CSV**.

### 4.7 Opportunities
- Prompts where a competitor is mentioned more than you, with the gap.
- **AI analysis per opportunity** and an **AI-generated improvement plan** for the brand, grounded in the actual responses and cited domains.

### 4.8 Recommendations
- Summary: average visibility, engines needing attention, weak prompts, strongest engine.
- **Engine-by-engine guidance**, weakest first, with the specific prompts where the brand is missing on that engine.
- Grounded tips on how each engine sources answers (e.g. Perplexity cites third-party sources directly; Gemini leans on Google's index; Grok on real-time X conversation).

### 4.9 Query Fan-Out
- For each tracked prompt, the **sub-queries a search-grounded AI assistant runs behind the scenes** before answering — i.e. the searches a brand needs to appear in.
- Copy, search on Google, regenerate. (Paid plans.)

### 4.10 Reports
- **Branded, print-ready PDF brand report**: key metrics, visibility trend, per-platform breakdown, competitors, citations, how to improve, per-prompt analytics.
- **Per-prompt reports**.
- **CSV exports**: Brand summary (daily), Prompt details (up to 300 prompts), Citations (top 100 domains), Competitors — each for 7 / 30 / 90 days.

### 4.11 Settings
- **Brand**: name, website, country (market), timezone, **domain aliases** (e.g. regional sites), check frequency, delete brand. Live brand preview.
- **Competitors**: add with website + description, remove; logos shown automatically.
- **Prompts**: add, pause/resume tracking, delete; topics & category distribution; per-prompt visibility, detection, top-3, avg position, citations, runs; per-prompt detail page.
- **LLMs**: enable/disable engines, switch engine on trial, choose model tier, **test availability** (live latency).
- **Billing**: usage this month (brands, prompts, checks, actual AI spend) and plans.

### 4.12 Localisation
- 16 markets: US, UK, Canada, Australia, India, Germany, France, Spain, Italy, Netherlands, Brazil, Mexico, Singapore, UAE, South Africa, Japan — checks are framed for the brand's market so answers reflect what a local searcher would see.

---

## 5. AI engines & models

| Engine | Maker | Brand colour | Starter / Trial model (cheap/fast) | Pro / Advanced model (upgraded) |
|---|---|---|---|---|
| ChatGPT | OpenAI | `#12A37F` | gpt-4o-mini | gpt-4o |
| Gemini | Google | `#3B72F6` | gemini-flash-lite-latest | gemini-flash-latest |
| Claude | Anthropic | `#C7643A` | claude-haiku-4-5 | claude-sonnet-5 |
| Perplexity | Perplexity AI | `#0E8AA3` | sonar | sonar-pro |
| Grok | xAI | `#7D4FA6` | grok-3-mini | grok-3 |

Official engine logos (LobeHub marks) already exist in `src/components/landing/engine-logo.tsx` (mono + brand variants).

---

## 6. Plans & pricing (actual values)

From the `plan_limits` table (seed + later migrations):

| Plan | Price | Brands | Prompts (workspace) | Engines per brand | Model tier |
|---|---|---|---|---|---|
| **Trial** | Free | 1 | 5 effective (DB says 10, app caps trial at 5) | 1 — Gemini **or** ChatGPT (switchable) | Cheap/fast |
| **Starter** | $49/mo | 1 | 50 | 3 of 5 | Cheap/fast |
| **Pro** | $129/mo | 2 | 150 | 3 of 5 | Upgraded models |
| **Advanced** | $299/mo | 5 | 350 | 5 of 5 | Upgraded models |

**Included in every plan:** real direct AI APIs, mention/sentiment/position tracking, share of voice vs competitors, citation leaderboard & source tracking, opportunities, query fan-out *(app gates generation to paid plans)*, full run history with exact prompt/response.

> ⚠️ Pricing inconsistencies to resolve before publishing — see [Open questions](#15-open-questions-for-the-team).

---

## 7. Truth guardrails for marketing copy

Things the landing page must **not** claim yet, because the product doesn't do them today:

| Don't claim | Reality today | Safe alternative copy |
|---|---|---|
| "Automatic daily monitoring" / "set and forget" | A scheduler endpoint exists but **is not wired to a cron trigger**; checks run on demand ("Run check now") | "Run checks on demand" — or ship the cron first |
| "Start your 14-day free trial" (any number of days) | `trial_ends_at` is **never set** by the app — trial length is undefined | "Start free" until the trial length is decided |
| Online checkout / annual discount | Billing is **not connected** ("Billing coming soon"); no yearly prices exist | "Contact us" / "Get started" CTAs; monthly prices only |
| Alerts / notifications | No notification system | Omit, or list under "Coming soon" |
| White-label reports | Reports are **MentionIndex–branded** | "Branded, print-ready reports" |
| Customer logos, testimonials, "10,000 brands tracked" | None exist | Use product proof (real UI, real responses) instead of social proof |
| Using **Nike / adidas / Puma** in public screenshots | Dev dummy data uses real trademarks | Re-seed marketing screenshots with a **fictional brand** (e.g. "Northwind Running") |

---

## 8. Brand identity

**Name:** MentionIndex (never "AI Visibility Tracker" — that was the old name).

**Mark:** a "V" drawn as **two separate rounded strokes** meeting near the bottom with a small gap (`src/components/brand/logo.tsx`, `LogoMark`).
- Light: graphite strokes on Mist tile · Dark: white strokes on graphite tile.
- App icon: graphite rounded tile with the white V (`src/app/icon.svg`).

**Personality:** quiet, precise, confident, trustworthy — analytics you can audit. *"A quieter palette."* Think Apple product pages / Linear / Vercel — **not** neon AI-startup gradients.

**Voice & tone**
- Plain, specific, evidence-first ("Checked against the real ChatGPT API", not "revolutionary AI magic").
- Short bold statements + calm supporting copy.
- Numbers over adjectives. Never overclaim (see §7).

**Taglines bank**
- Be seen. Be considered.
- Your brand. Through the lens of AI.
- See where you stand.
- Understand your brand's presence in AI search.
- *(proposed)* Know what AI says about you — before your customers do.
- *(proposed)* The answers changed. Your visibility should too.

**Typography**
- **Geist** (sans) for headlines and UI, **Geist Mono** for data/code/model names.
- Headlines heavy (700–800), tight tracking (−0.02 to −0.035em); body 400; eyebrow labels small uppercase with wide tracking.

**Do / Don't**
- ✅ Monochrome base, graphite pill CTAs, hairline borders, generous whitespace, real product UI.
- ✅ Colour only where it carries meaning: engine identity, sentiment, status.
- ❌ No green brand accent (old identity), no candy gradients, no orbit/particle animations, no generic "AI template" look (glowing blobs, fake 3D, stock robots).

---

## 9. Brand colours (full token reference)

### 9.1 Core palette (from the identity PDF)

| Name | Hex | Role |
|---|---|---|
| **White** | `#FFFFFF` | Paper — cards, surfaces |
| **Mist** | `#F5F5F7` | Canvas — page background, sidebar, icon tile |
| **Silver** | `#D2D2D7` | Chart axes, dividers, disabled |
| **Graphite** | `#1D1D1F` | Primary text, primary CTA, logo |

### 9.2 UI neutrals (derived, light mode)

| Token | Hex | Use |
|---|---|---|
| `canvas` | `#F5F5F7` | Page background |
| `paper` | `#FFFFFF` | Cards |
| `line` | `#E5E5EA` | Hairline borders, grid |
| `text` | `#1D1D1F` | Headings, body |
| `text-muted` | `#6E6E73` | Secondary copy |
| `text-faint` | `#A1A1A6` | Captions, placeholders |
| `signal` | `#1D1D1F` | Accent = graphite |
| `signal-strong` | `#000000` | Pressed / emphasis |
| `signal-wash` | `#EDEDF0` | Soft highlight fill |
| `ink-2` / `ink-3` | `#2C2C2E` / `#3A3A3C` | Dark sections, dark cards |
| `ink-muted` | `#8E8E93` | Muted text on dark sections |

### 9.3 Dark mode

| Token | Value |
|---|---|
| `canvas` | `#111112` |
| `paper` | `#1D1D1F` |
| `line` | `rgba(255,255,255,0.10)` |
| `text` / `text-muted` / `text-faint` | `#F5F5F7` / `#A1A1A6` / `#6E6E73` |
| `signal` (accent flips to near-white) | `#F5F5F7` |

### 9.4 Semantic

| Token | Hex | Wash |
|---|---|---|
| Positive (sentiment / success) | `#178A5B` | `#178A5B` @ 10% |
| Neutral (sentiment) | `#D9A404` | — |
| Negative (sentiment / error) | `#C1382F` | — |
| Amber (warning / partial / trial) | `#B5720A` | `#FAF1E0` |
| Red (danger / failed) | `#B3423A` | `#F9EBE9` |

### 9.5 AI engine identity (validated categorical palette)

| Engine | Hex |
|---|---|
| ChatGPT | `#12A37F` |
| Gemini | `#3B72F6` |
| Claude | `#C7643A` |
| Perplexity | `#0E8AA3` |
| Grok | `#7D4FA6` |

### 9.6 Avatar tones (letter avatars)
Graphite `#46464D→#18181B`, Emerald `#2F5F52→#0F2620`, Indigo `#3B4A7A→#141A36`, Espresso `#6A4A34→#26170D`, Plum `#56407A→#1E1330`, Ocean `#2F5870→#0E202C`, Wine `#6E3544→#281016`, Olive `#55603F→#1D2214`.

### 9.7 Colour usage ratio for the landing page
- **~85% neutrals** (Mist canvas, White cards, Graphite type)
- **~10% Graphite accents** (CTAs, dark feature band, stat numerals)
- **~5% meaningful colour** (engine logos/lines, sentiment, status chips) — never decorative.

Radius: `0.75rem` (12px) base; cards `16px`; hero panels `24px`. Shadows: soft, low-opacity graphite (e.g. `0 14px 34px -22px rgba(29,29,31,.45)`).

---

## 10. Landing page — strategy

**Goal:** convert agencies and brand teams into sign-ups (trial) by making AI-search visibility feel **urgent, measurable and fixable** — with proof, not hype.

**Primary CTA:** `Start free` → `/signup`
**Secondary CTA:** `See a live example` → interactive demo / sample-data dashboard
**Logged-in state:** header CTA becomes `Open dashboard` (already supported by `isAuthenticated`).

**Narrative arc (the scroll):**
1. *Hook* — AI now answers your customers' questions. Are you in the answer?
2. *Proof* — the 5 real engines, the real dashboard, the real response.
3. *Understand* — visibility, share of voice, citations.
4. *Act* — opportunities, recommendations, query fan-out, reports.
5. *Trust* — real APIs, auditable data, transparent costs.
6. *Decide* — pricing, FAQ, final CTA.

**Premium feel comes from:** restraint (lots of whitespace), real product UI rendered crisply, precise typography, one dark "feature band" for contrast, subtle scroll-linked motion, and meaningful micro-interactions (engine lines drawing in, numbers counting up once).

---

## 11. Landing page — section-by-section plan

> Each section lists **purpose → content → visual/interaction → notes**. Copy is draft.

### 0. Announcement bar *(optional)*
- **Content:** "New: Query Fan-Out — see the searches AI runs before it answers →"
- **Visual:** slim graphite bar, white text, dismissible.

### 1. Header / navigation
- **Content:** Logo (V mark + "MentionIndex") · Product (mega menu: Visibility, Share of Voice, Citations, Opportunities, Recommendations, Query Fan-Out, Reports) · Platforms (ChatGPT, Gemini, Claude, Perplexity, Grok → `/platforms/[slug]`) · Pricing · Blog · **Log in** · **Start free** (graphite pill).
- **Visual:** sticky, transparent over hero → blurred white with hairline border on scroll. Theme toggle.
- **Notes:** `landing-header.tsx` + `mega-menu.tsx` exist; restyle, keep routes.

### 2. Hero
- **Purpose:** instant clarity + desire.
- **Content:**
  - Eyebrow chip: "AI search visibility for brands & agencies"
  - H1: **See where you stand.**
  - Sub: "MentionIndex checks what ChatGPT, Gemini, Claude, Perplexity and Grok say about your brand — mentions, ranking, sentiment, sources and competitors — straight from their official APIs."
  - CTAs: `Start free` · `See a live example`
  - Micro-proof line: "5 AI engines · Real APIs, no scraping · Setup in minutes"
- **Visual:** large, crisp **product hero panel** (Overview dashboard) in a soft Mist frame with depth shadow; engine lines draw in on load; 2–3 floating detail cards (e.g. "Visibility 62% ▲12 pts", "Mentioned #1 on Perplexity", sentiment chip). Very subtle grid backdrop fading out.
- **Notes:** `hero.tsx`, `hero-float-cards.tsx` exist. No orbit/constellation effects.

### 3. Engine trust strip
- **Purpose:** credibility in one glance.
- **Content:** "Checked against the real APIs of" + 5 official logos (mono, colourise on hover) + model names in mono on hover (gpt-4o, gemini-flash, claude-sonnet-5, sonar-pro, grok-3).
- **Visual:** single calm row, hairline dividers.
- **Notes:** `engine-strip.tsx`, `engine-logo.tsx`.

### 4. The shift (problem → stakes)
- **Purpose:** make it urgent.
- **Content:** H2 "Your customers stopped scrolling results. They ask AI." Left: classic search result list (you're #3). Right: one AI answer that names **two competitors and not you**. Caption: "Ranking on Google doesn't mean you're in the answer."
- **Visual:** side-by-side cards; the AI answer types in; competitor names highlight amber, your absence shown as a dashed empty slot.
- **Notes:** `value-shift.tsx` exists — rework content.

### 5. Live product demo (interactive)
- **Purpose:** let visitors *feel* the product.
- **Content:** tabbed or segmented control: **Overview · Visibility · Share of Voice · Citations · Run History**. Each tab swaps a real UI render with a 1-line explanation.
- **Visual:** big framed browser-less panel; tabs as graphite pill segmented control; smooth crossfade; hotspots with small labels.
- **Notes:** `dashboard-preview.tsx`, `engine-demo.tsx` exist. Use **fictional brand** data.

### 6. Metrics that matter (what we measure)
- **Purpose:** explain the numbers.
- **Content:** 6 compact tiles — **Visibility score**, **Average position**, **Sentiment**, **Share of voice**, **Citations**, **Detection & top-3 rate** — each with a one-line definition and a mini visual (bar, donut, rank chips).
- **Visual:** bento-lite grid, monochrome with a single meaningful colour per tile.

### 7. How it works
- **Purpose:** show it's easy.
- **Content (4 steps, matches onboarding):**
  1. **Add your domain** — we draft your brand profile and find competitors.
  2. **Pick the questions** — AI-suggested prompts for your market.
  3. **Choose your engines** — ChatGPT, Gemini, Claude, Perplexity, Grok.
  4. **See your results** — visibility, rankings, sources and gaps.
- **Visual:** horizontal step rail with a thin progress line that fills on scroll; each step shows a small real UI crop from the wizard.
- **Notes:** `how-it-works.tsx` exists.

### 8. "Proof in the raw" — transparency section *(differentiator)*
- **Purpose:** trust.
- **Content:** H2 "Every number traces back to a real answer." Show a Run History expansion: the prompt, the engine logo, the **full response** with the brand highlighted and competitors marked, citations listed underneath.
- **Visual:** dark graphite **feature band** (the one dark section on the page) with the response card glowing softly; highlight chips animate in sequence.

### 9. From insight to action (feature bento)
- **Purpose:** show depth.
- **Content (bento grid):**
  - **Opportunities** — prompts where competitors beat you, with AI analysis. *(large tile)*
  - **Recommendations** — engine-specific fixes, weakest engine first.
  - **Query Fan-Out** — the hidden searches AI runs before answering.
  - **Citations** — the domains AI trusts in your category.
  - **Reports** — branded PDF + CSV exports for clients.
  - **Competitors & share of voice** — you vs the brands AI recommends.
- **Visual:** mixed-size tiles, each with a real mini UI; hover lifts tile and reveals a detail.
- **Notes:** `feature-grid.tsx` exists.

### 10. Engine-by-engine intelligence
- **Purpose:** show expertise per platform.
- **Content:** 5 cards (logo + brand colour accent line): how each engine sources answers and what moves it (from the Recommendations tips). Link each to `/platforms/[slug]`.
- **Visual:** horizontal scroll-snap on mobile, 5-column on desktop.

### 11. Built for agencies
- **Purpose:** speak to the primary buyer.
- **Content:** Workspaces per client · multiple brands · brand switcher · roles · branded reports · CSV exports · ⌘K navigation · usage & AI-spend transparency.
- **Visual:** split layout — copy left, stacked UI (workspace switcher + report cover + CSV list) right.

### 12. Why MentionIndex (comparison)
- **Purpose:** handle "why not X?".
- **Content:** comparison table — *MentionIndex* vs *scraping-based tools* vs *manual spot-checking*: official APIs · stored raw responses · per-engine model choice · citation tracking · competitor share of voice · cost transparency · localized markets.
- **Visual:** clean table, graphite check marks, muted crosses. No competitor names.
- **Notes:** `why-us.tsx` exists.

### 13. Pricing
- **Purpose:** decide.
- **Content:** Trial card (free, 1 brand, 5 prompts, 1 engine) + **Starter $49 · Pro $129 · Advanced $299** with real limits (§6). Pro highlighted "Recommended". "Included in every plan" checklist. Monthly only.
- **Visual:** 3 cards + slim trial strip above; highlighted card with graphite ring; plan icons.
- **Notes:** `pricing.tsx` exists. CTAs: `Start free` (no checkout until billing is live).

### 14. FAQ
- Suggested questions:
  - What is AI search visibility / GEO?
  - Which AI engines do you check, and which models?
  - Do you scrape AI chat interfaces? *(No — official APIs only.)*
  - How is the visibility score calculated?
  - How often are checks run? *(On demand today — update when scheduling ships.)*
  - Can I track competitors?
  - What markets / countries are supported? *(16)*
  - Can I export reports for clients?
  - What's included in the free trial?
  - Is my data private?
- **Notes:** `faq.tsx` exists; accordion.

### 15. Final CTA
- **Content:** H2 "Be seen. Be considered." Sub "Find out what AI says about your brand today." CTAs `Start free` · `See a live example`.
- **Visual:** large Mist panel with the V mark as a faint oversized watermark; one engine-line motif.
- **Notes:** `final-cta.tsx` exists.

### 16. Footer
- **Content:** logo + tagline "Your brand. Through the lens of AI." · Product links · Platforms · Resources (Blog) · Company · Legal (Privacy, Terms) · theme toggle · ©.
- **Notes:** `landing-footer.tsx` exists.

---

## 12. Design system for the landing page

**Layout**
- Max content width 1200px (hero visuals up to 1280px); 12-column grid; side gutter ≥ 24px (16px mobile).
- Section rhythm: 120–160px vertical padding desktop, 72–96px mobile.

**Type scale (Geist)**
| Style | Size / line-height | Weight | Tracking |
|---|---|---|---|
| Display (hero H1) | 64–80 / 1.0 | 800 | −0.035em |
| H2 | 44–52 / 1.05 | 700 | −0.03em |
| H3 | 24–28 / 1.2 | 600 | −0.02em |
| Body L | 18–20 / 1.6 | 400 | 0 |
| Body | 15–16 / 1.6 | 400 | 0 |
| Eyebrow | 11–12 / 1 | 600 uppercase | +0.12em |
| Data / model names | Geist Mono 13 | 500 | 0 |

**Components**
- Buttons: primary **graphite pill** (h-11/12, white text, soft graphite shadow); secondary white pill with hairline border; text links with arrow that nudges on hover.
- Cards: white, 16px radius, 1px `#E5E5EA` border, soft shadow on hover only.
- Chips: small pills — neutral (Mist), positive/amber/red tinted for status.
- One **dark feature band** (Graphite `#1D1D1F`) for contrast (§11.8).

**Motion (subtle, purposeful)**
- Fade-and-rise on scroll (12–16px, 400–500ms, ease-out), staggered.
- Chart lines draw in once; numbers count up once.
- Hover: 2px lift + shadow; logos mono → colour.
- Respect `prefers-reduced-motion`. **No** orbit, particle, parallax-heavy or constant looping animations.

**Imagery**
- Real product UI, rendered sharp (retina), with a fictional brand.
- Official engine logos only. No stock photos, robots or AI clichés.

**Quality bars**
- Light + dark mode parity.
- Lighthouse ≥ 95 performance/accessibility; CLS ≈ 0; LCP < 2s (hero panel as optimized image or lightweight SVG/HTML).
- WCAG AA contrast (muted grey `#6E6E73` on white passes for body text).
- Fully responsive down to 360px.

---

## 13. Existing landing components (reuse / replace)

Current `/` page order: Header → Hero → EngineStrip → DashboardPreview → ValueShift → HowItWorks → FeatureGrid → WhyUs → Pricing → Faq → FinalCta → Footer.

| File | Plan |
|---|---|
| `landing-header.tsx`, `mega-menu.tsx` | Restyle, keep |
| `hero.tsx`, `hero-float-cards.tsx` | Rebuild visuals & copy |
| `engine-strip.tsx`, `engine-logo.tsx` | Keep (logos are official) |
| `dashboard-preview.tsx`, `engine-demo.tsx` | Evolve into tabbed live demo (§11.5) |
| `value-shift.tsx` | Rework as "The shift" (§11.4) |
| `how-it-works.tsx` | Rebuild with wizard crops (§11.7) |
| `feature-grid.tsx` | Rebuild as bento (§11.9) |
| `why-us.tsx` | Rebuild as comparison table (§11.12) |
| `pricing.tsx` | Update to real limits (§6) |
| `faq.tsx`, `final-cta.tsx`, `landing-footer.tsx` | Restyle, update copy |
| `constellation.tsx` | **Remove** (orbit/constellation style was rejected) |
| `motion-primitives.tsx` | Reuse for scroll reveals |
| New | Metrics tiles (§11.6), Proof band (§11.8), Engine intelligence (§11.10), Agencies (§11.11) |

Related marketing routes that already exist: `/product/[slug]`, `/platforms/[slug]`, `/blog`, `/login`, `/signup`.

---

## 14. Assets checklist

- [ ] Fictional demo brand + seeded data for screenshots (replace Nike/adidas/Puma)
- [ ] High-res UI captures: Overview, Visibility, Share of Voice, Citations, Run History (expanded), Opportunities, Recommendations, Query Fan-Out, Reports (PDF cover), onboarding steps — light **and** dark
- [ ] V mark SVG (light/dark), wordmark lockup, OG image (1200×630), favicon set
- [ ] Official engine logos (have) + permission/usage check for each brand's guidelines
- [ ] Final copy for every section (use §8 voice)
- [ ] FAQ answers approved
- [ ] Legal pages (Privacy, Terms)
- [ ] Analytics events: hero CTA, demo tab changes, pricing CTA, sign-up start

---

## 15. Open questions for the team

1. **Trial length** — how many days? (`trial_ends_at` is never set today.)
2. **Trial prompt limit** — 10 (database) or 5 (app cap)? Pick one and align both.
3. **Trial engines** — trial allows 1 engine (Gemini or ChatGPT). Some older copy says "3 AI engines included" — confirm the message.
4. **Scheduling** — ship automatic daily/cron checks before launch, or market "on demand"?
5. **Billing** — will checkout (Stripe) be live at launch? Annual pricing/discount?
6. **Pro vs Starter engines** — both are "3 of 5"; is Pro's differentiator only brands/prompts/upgraded models? Consider 4 engines on Pro for a clearer ladder.
7. **Social proof** — any design partners/beta agencies who can provide logos or quotes?
8. **Demo** — static screenshots, an interactive HTML demo, or a public sample-data dashboard?
9. **Domain & SEO** — primary domain, blog strategy, target keywords ("AI search visibility", "GEO tool", "ChatGPT brand monitoring").
10. **Legal** — confirm usage rights for AI engine logos on marketing pages.
