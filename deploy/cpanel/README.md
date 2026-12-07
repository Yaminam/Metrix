# Deploying on cPanel

Needs a cPanel with **Setup Node.js App** (CloudLinux / Passenger) and Node 20.9 or newer (choose 22 if offered).
Ask your host if that icon is missing. Plain shared hosting without it cannot run this app.

## 1. Build the bundle (not on the server)
cPanel servers are usually too small to build Next.js. Build on a **Linux** machine or CI runner:
```
cp .env.local.example .env.production     # fill in real values, see docs/deploy-env.md
./deploy/build-cpanel.sh                  # produces deploy/visibilityos-cpanel.zip
```
Do not build on a Mac and upload: native modules would be for the wrong operating system.
Optional Sentry source maps: `export SENTRY_AUTH_TOKEN=...` before building.

## 2. Create the app in cPanel
1. cPanel -> **Setup Node.js App** -> **Create Application**.
2. Node version 22 (or 20.9+), mode **Production**, application root `visibilityos`, application URL `haylow.ai`, startup file `app.js`.
3. Upload `visibilityos-cpanel.zip` into `~/visibilityos` with File Manager and **Extract** it there.
4. Add every server-side variable from `docs/deploy-env.md` in **Environment variables** on that screen
   (service role key, AI provider keys, RESEND_API_KEY, EMAIL_FROM, STAFF_EMAILS, STAFF_NOTIFY_EMAIL, CRON_SECRET).
   Also `NEXT_PUBLIC_SITE_URL=https://haylow.ai`.
5. Click **Restart**. Open the site.

## 3. HTTPS
cPanel -> **SSL/TLS Status** -> run AutoSSL for haylow.ai.

## 4. India-only gate
Put the domain behind **Cloudflare** (free plan, proxy on). The app reads Cloudflare's country header.
Without it there is no country header and the gate lets everyone in.

## 5. Daily job
cPanel -> **Cron Jobs** -> add, daily at 21:30 server time (03:00 IST if the server is on UTC):
```
30 21 * * * curl -fsS -m 900 -X POST https://haylow.ai/api/cron/run-checks -H "Authorization: Bearer YOUR_CRON_SECRET" > /dev/null 2>&1
```
Check your server's timezone in cPanel and adjust the hour if it isn't UTC.

**Optional, not installed.** Brand Index runs are started manually by staff, so this job is not part of the standard setup. Install it only if runs should be driven automatically.

Add a second job for Brand Index runs, every 10 minutes (one batch per call; keep it at 10 minutes or more):
```
*/10 * * * * curl -fsS -m 320 -X POST https://haylow.ai/api/cron/brand-index -H "Authorization: Bearer YOUR_CRON_SECRET" -H "Content-Type: application/json" -d '{"action":"tick"}' > /dev/null 2>&1
```

## 6. Updating
Rebuild the zip, upload, extract over the old files, and **Restart** the app.
Database migrations are applied separately with the Supabase CLI.

## Known limits on cPanel
- Request time limits: the daily job can run for many minutes. If the host cuts long requests, ask them to raise the
  Passenger/Apache timeout for that URL, or split the job by project.
- Memory: the app is small at runtime, but ask the host for at least 1 GB.
