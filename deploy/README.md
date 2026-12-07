> Using cPanel? See `deploy/cpanel/README.md`. This file is for a server where you have root and Docker.

# Deploying MentionIndex on your own server

## 1. Server
Any Linux server with Docker and nginx. Open ports 80 and 443 only.

## 2. Environment
Copy `.env.local.example` to `.env.production` on the server and fill in real values (see `docs/deploy-env.md`).
Keep it out of git. Set `chmod 600 .env.production`.

## 3. Build and start
```
docker compose -f deploy/docker-compose.yml --env-file .env.production up -d --build
```
Optional Sentry source maps: `export SENTRY_AUTH_TOKEN=...` before that command.

## 4. HTTPS and domain
Use `deploy/nginx.conf`, then `certbot --nginx`. Point `haylow.ai` DNS at the server.

## 5. India-only gate
The gate reads the visitor's country from `CF-IPCountry`. Proxy the domain through Cloudflare (free plan is fine).
Without it there is no country header and the gate lets everyone in.

## 6. Daily job (crontab -e on the server)
```
30 21 * * * curl -fsS -m 900 -X POST https://haylow.ai/api/cron/run-checks -H "Authorization: Bearer YOUR_CRON_SECRET" >> /var/log/visibilityos-cron.log 2>&1
```
That is 03:00 IST. It replaces the GitHub workflow if you use this instead.

**Optional, not installed.** Brand Index runs are started manually by staff, so this job is not part of the standard setup. Install it only if runs should be driven automatically.

Brand Index runs, every 10 minutes. Each call does one batch of the run that is due (run 1 from the 1st, run 2
from the 15th) and emails STAFF_NOTIFY_EMAIL when a run is ready for review. Keep it at 10 minutes or more so
calls never overlap:
```
*/10 * * * * curl -fsS -m 320 -X POST https://haylow.ai/api/cron/brand-index -H "Authorization: Bearer YOUR_CRON_SECRET" -H "Content-Type: application/json" -d '{"action":"tick"}' >> /var/log/visibilityos-cron.log 2>&1
```

## 7. Update
```
git pull && docker compose -f deploy/docker-compose.yml --env-file .env.production up -d --build
```
Database migrations are applied separately with the Supabase CLI.
