#!/usr/bin/env bash
# Builds a ready-to-upload bundle for cPanel: deploy/visibilityos-cpanel.zip
# Run from the project root on a Linux machine or CI runner, with your real
# production values in .env.production (NEXT_PUBLIC_* values are baked in at build time).
set -euo pipefail
[ -f .env.production ] || { echo ".env.production is missing"; exit 1; }
set -a; . ./.env.production; set +a

pnpm install --frozen-lockfile
pnpm build

OUT=deploy/cpanel-bundle
rm -rf "$OUT" deploy/visibilityos-cpanel.zip
cp -R .next/standalone "$OUT"
mkdir -p "$OUT/.next"
cp -R .next/static "$OUT/.next/static"
[ -d public ] && cp -R public "$OUT/public"
cp deploy/cpanel/app.js "$OUT/app.js"
# Secrets are set in the cPanel app screen, never shipped in the bundle.
rm -f "$OUT"/.env*
(cd "$OUT" && zip -qr ../visibilityos-cpanel.zip .)
echo "Built deploy/visibilityos-cpanel.zip"
