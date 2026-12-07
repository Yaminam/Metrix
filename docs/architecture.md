# Architecture

Metrix is one Next.js (App Router) application backed by Supabase. This page explains where code lives and
which way imports are allowed to point. Read it before adding a file.

## Layers

```
                 ┌──────────────────────────────────────────────┐
  src/app        │ routes only: pages, layouts, route handlers,  │
                 │ server actions and route-private components   │
                 └──────────────┬───────────────────────────────┘
                                │
  src/features   ┌──────────────▼───────────────────────────────┐
                 │ UI owned by one product area                  │
                 │ (dashboard, marketing, auth, reports, …)      │
                 └──────┬────────────────────────┬──────────────┘
                        │                        │
  src/components ┌──────▼──────────┐   src/server ┌▼──────────────────────────┐
  shared UI      │ ui, brand,      │   server-only│ providers, privileged     │
                 │ charts, theme…  │              │ clients, secrets, email…  │
                 └──────┬──────────┘              └────────┬──────────────────┘
                        │                                  │
  src/lib · src/config · src/content   ◄───────────────────┘
  isomorphic logic, static config, marketing/blog/legal copy
```

| Folder | Holds | May import |
| --- | --- | --- |
| `src/app` | Routes, grouped by audience (see below). Server actions live next to the route that owns them. | anything |
| `src/features/<feature>/components` | UI that belongs to one product area. | `components`, `lib`, `config`, `content`, `hooks`; server actions from `app` |
| `src/components` | Feature-agnostic UI: `ui/` (shadcn primitives + `app-kit.tsx`), `brand/`, `charts/`, `theme/`, `analytics/`, `answer/`, and `billing/upgrade-prompt.tsx` (the app-wide plan-limit modal host). | `lib`, `config`, `content`, `hooks` |
| `src/server/<domain>` | Code that must never reach the browser: AI engine providers, run orchestration, billing/Dodo, Supabase service/cookie clients, email, Slack, GSC OAuth, rate limiting, staff auth, OG image rendering. | `server`, `lib`, `config`, `content` |
| `src/lib` | Isomorphic code: generic utilities at the top level and pure domain logic in `lib/<domain>/` (metrics, run rules, billing maths, prompt labels…). Functions take an injected `SupabaseClient` instead of creating privileged ones. | `lib`, `config`, `content` |
| `src/config` | Static, leaf configuration: site constants, the engine registry, countries, the legal entity. | nothing in `src` |
| `src/content` | Marketing, blog, compare and legal copy as typed data. | `config` |
| `src/hooks`, `src/types`, `src/assets` | React hooks, ambient types, binary assets (fonts for OG images). | — |

### Placement rule

A file goes in `src/server` when it imports `server-only`, `next/headers` or `next/cache`, a Node built-in,
a provider SDK, the service or cookie Supabase client, reads a secret, or depends on a file that does.
Otherwise it goes in `src/lib`, `src/config` or `src/content`. Client components can import `lib`, so
anything in `lib` must stay safe for the browser bundle.

## Route groups

Route groups organise `src/app` by audience. They do not change any URL.

| Group | Routes |
| --- | --- |
| `(marketing)` | `/`, pricing, product, platforms, compare, tools, about, contact, legal pages, free report, try-now |
| `(auth)` | login, signup, forgot/reset password, auth callback, invite, accept-terms |
| `(workspace)` | the signed-in app: `/orgs/**`, dashboard, account, billing |
| `(portal)` | client portal and shared report links (`/client/**`, `/reports/**`) |
| `(staff)` | the control panel (`/staff/**`, served under `ADMIN_PATH`) and its login |
| `(feeds)` | machine-readable feeds: `llms.txt`, `llms-full.txt`, `feed.xml`, `ai/*.json`, IndexNow key, verification files |

Things that stay at the root of `src/app` on purpose:

- `layout.tsx`, `globals.css`, `global-error.tsx`, `favicon.ico`, `icon.svg`, `robots.ts`, `sitemap.ts`, `opengraph-image.tsx` and `api/`.
- `blog/`, because it has its own `opengraph-image`. Next adds a hash suffix to metadata image URLs inside a route group, and the blog pages link to `/blog/<slug>/opengraph-image` directly. Never put a metadata image file inside a group.

The staff gate lives in `(staff)/staff/layout.tsx`. Do not hoist it to `(staff)/layout.tsx`: it would also
wrap `/staff-login` and redirect forever. `revalidatePath` calls that use a route *pattern* must include
the group, e.g. `revalidatePath("/(workspace)/orgs/[orgId]/billing", "page")`.

## Design system

The brand lives in tokens in `src/app/globals.css`. Components use the token utilities, never raw hex values.

| Token | Light | Use |
| --- | --- | --- |
| `ink` / `text` | `#171A1F` | text, primary buttons, dark bands |
| `signal` | `#F05A36` (Orange) | the single accent: fills, bars, highlights, CTAs (white text on top) |
| `signal-strong` / `brand` | `#C23F1C` | accent text and icons on light surfaces (AA contrast) |
| `canvas` | `#F3F4F6` (Cloud) | app background |
| `paper` | `#FFFFFF` | cards |
| `text-faint` | `#68717D` (Slate) | secondary text |

Type: Manrope (`font-display`, all `h1`–`h4`), Inter (`font-sans`, the interface), Baskervville
(`font-serif`, the landing hero and quoted buyer questions), Geist Mono (`font-mono`, figures).
The logo mark and its path data live in `src/components/brand/logo.tsx`.

Every theme-able surface supports light and dark (`.dark` on `<html>`). Engine colours
(`engine-chatgpt`, `engine-gemini`, …) keep their meaning in both themes and are only used for per-engine series.

## Conventions

- File names are kebab-case. Server action files are `actions.ts` or `*-actions.ts`. Pure rule modules are `rules.ts`, shared types `types.ts`. Don't repeat the folder name in a file name.
- No new barrel (`index.ts`) files. The two existing ones (`server/runs`, `server/analysis`) are server-only entry points. A barrel that mixes client and server code pulls server code into client bundles.
- Tests live in `tests/*.test.ts` (Vitest, `@` aliased to `src`, `server-only` stubbed). `tests/architecture.test.ts` enforces the import directions above.
- Dev-only design previews live under `src/app/(portal)/reports/dev-preview/` and return 404 outside development.

## Path history

The December 2026 restructure moved most files. `scripts/restructure/map.json` lists every old → new
path. Comments in `supabase/migrations/**` still use the old paths, because migrations are history.
To rebase a branch from before the move, rebase (git follows the renames), then point any remaining
imports at their new paths using that map; `pnpm typecheck` lists every one that is left.
