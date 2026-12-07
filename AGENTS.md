<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Where things go

Read `docs/architecture.md` before adding a file. In short: routes in `src/app/(group)/…`, feature UI in
`src/features/<feature>/components`, shared UI in `src/components`, server-only code in `src/server/<domain>`,
browser-safe logic in `src/lib`, static config in `src/config`, copy in `src/content`. Use the design tokens in
`src/app/globals.css` (Ink, Orange, Cloud, Slate), never raw hex values. `pnpm check` runs lint, types and tests.
