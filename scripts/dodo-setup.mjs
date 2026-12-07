// One-time setup: create the Dodo Payments products (6 plan subscriptions, 2 credit add-ons) and, if a
// public URL is given, the webhook endpoint. Every new id (and the webhook signing secret) is written
// straight into .env.local; secrets are never printed.
//
// Run:  node --env-file=.env.local scripts/dodo-setup.mjs [--webhook-url https://your-site/api/dodo/webhook]
//
// Safe to run again: anything whose env var is already set is skipped, so nothing is created twice.
// Uses DODO_PAYMENTS_ENVIRONMENT (test_mode by default). Prices mirror PLAN_DEFS / ADDONS in
// src/lib/commercials.ts; keep the two in step if prices change.
import { readFileSync, writeFileSync } from "node:fs";

const ENV_FILE = ".env.local";
const key = process.env.DODO_PAYMENTS_API_KEY;
if (!key) throw new Error("Set DODO_PAYMENTS_API_KEY in .env.local first.");
const live = process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode";
const base = live ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
const webhookUrl = (() => {
  const i = process.argv.indexOf("--webhook-url");
  return i > -1 ? process.argv[i + 1] : null;
})();

// USD cents. Plans renew open-endedly (10-year subscription period); customers cancel from Billing.
const PLANS = [
  { env: "DODO_PRODUCT_STARTER_MONTHLY", name: "MentionIndex Starter (monthly)", cents: 4900, every: "Month" },
  { env: "DODO_PRODUCT_STARTER_ANNUAL", name: "MentionIndex Starter (annual)", cents: 49000, every: "Year" },
  { env: "DODO_PRODUCT_PRO_MONTHLY", name: "MentionIndex Pro (monthly)", cents: 12900, every: "Month" },
  { env: "DODO_PRODUCT_PRO_ANNUAL", name: "MentionIndex Pro (annual)", cents: 129000, every: "Year" },
  { env: "DODO_PRODUCT_ADVANCED_MONTHLY", name: "MentionIndex Advanced (monthly)", cents: 29900, every: "Month" },
  { env: "DODO_PRODUCT_ADVANCED_ANNUAL", name: "MentionIndex Advanced (annual)", cents: 299000, every: "Year" },
];
const ADDONS = [
  { env: "DODO_PRODUCT_ADDON_CREDITS_500", name: "MentionIndex +500 credits", cents: 3900 },
  { env: "DODO_PRODUCT_ADDON_CREDITS_1500", name: "MentionIndex +1,500 credits", cents: 9900 },
];

async function call(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${key}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

/** Sets KEY=value in .env.local: replaces an existing (possibly empty) line, or appends one. */
function saveEnv(name, value) {
  let text = readFileSync(ENV_FILE, "utf8");
  const line = `${name}=${value}`;
  const re = new RegExp(`^${name}=.*$`, "m");
  text = re.test(text) ? text.replace(re, line) : `${text.replace(/\s*$/, "")}\n${line}\n`;
  writeFileSync(ENV_FILE, text);
  process.env[name] = value;
}

const has = (name) => Boolean(process.env[name] && process.env[name].trim());

console.log(`Dodo ${live ? "LIVE" : "TEST"} mode`);
if (!has("DODO_PAYMENTS_ENVIRONMENT")) saveEnv("DODO_PAYMENTS_ENVIRONMENT", live ? "live_mode" : "test_mode");

for (const p of PLANS) {
  if (has(p.env)) { console.log(`skip  ${p.env} (already set)`); continue; }
  const created = await call("/products", {
    name: p.name,
    tax_category: "saas",
    price: {
      type: "recurring_price",
      currency: "USD",
      price: p.cents,
      purchasing_power_parity: false,
      tax_inclusive: false,
      payment_frequency_count: 1,
      payment_frequency_interval: p.every,
      subscription_period_count: 10,
      subscription_period_interval: "Year",
      trial_period_days: 0,
    },
    metadata: { app: "haylow", key: p.env },
  });
  saveEnv(p.env, created.product_id);
  console.log(`made  ${p.env} = ${created.product_id}`);
}

for (const a of ADDONS) {
  if (has(a.env)) { console.log(`skip  ${a.env} (already set)`); continue; }
  const created = await call("/products", {
    name: a.name,
    tax_category: "saas",
    price: { type: "one_time_price", currency: "USD", price: a.cents, purchasing_power_parity: false, tax_inclusive: false },
    metadata: { app: "haylow", key: a.env },
  });
  saveEnv(a.env, created.product_id);
  console.log(`made  ${a.env} = ${created.product_id}`);
}

if (webhookUrl) {
  if (has("DODO_PAYMENTS_WEBHOOK_SECRET")) {
    console.log("skip  webhook (DODO_PAYMENTS_WEBHOOK_SECRET already set)");
  } else {
    // No event filter: the endpoint gets every event and ignores the ones it does not handle.
    const hook = await call("/webhooks", { url: webhookUrl, description: "MentionIndex billing" });
    const { secret } = await call(`/webhooks/${encodeURIComponent(hook.id)}/secret`);
    saveEnv("DODO_PAYMENTS_WEBHOOK_SECRET", secret);
    console.log(`made  webhook ${hook.id} -> ${webhookUrl} (secret saved to ${ENV_FILE})`);
  }
} else {
  console.log("no --webhook-url given: webhook not created (localhost can't receive webhooks; the checkout return page still applies payments).");
}

console.log("Done. Restart the dev server so it picks up the new values.");
