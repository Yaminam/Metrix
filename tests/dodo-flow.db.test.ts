// End-to-end billing simulation against the REAL database, with Dodo itself faked.
// Runs the actual payment code (ingestDodoPayment / syncDodoSubscription / recordDodoRefund) and the
// 0078/0079 SQL functions; only Dodo's API answers are made up. Throwaway accounts are created and
// deleted again. Skipped unless asked for:
//
//   RUN_DB_TESTS=1 npx vitest run tests/dodo-flow.db.test.ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DodoPayment, DodoSubscription } from "@/server/billing/dodo/client";

const RUN = process.env.RUN_DB_TESTS === "1";
if (RUN) process.loadEnvFile(".env.local");

type Sync = typeof import("@/server/billing/dodo/sync");
let sync: Sync;
let reconcile: typeof import("@/server/billing/subscription").reconcileAccountSubscription;
let db: SupabaseClient;

const stamp = Date.now();
const created: { userId: string; accountId: string }[] = [];

// ── Fake Dodo ────────────────────────────────────────────────────────────────
const payments = new Map<string, DodoPayment>();
const subs = new Map<string, DodoSubscription>();
const cancelledSubs: string[] = [];
const deps = {
  fetchPayment: async (id: string) => structuredClone(payments.get(id)!),
  fetchSubscription: async (id: string) => structuredClone(subs.get(id)!),
  audit: async () => {},
  cancelSubscription: async (id: string) => {
    cancelledSubs.push(id);
  },
};
const product = (key: string) => {
  const id = process.env[key];
  if (!id) throw new Error(`${key} missing in .env.local`);
  return id;
};
const PRICE = { starter_m: 4900, pro_m: 12900, advanced_a: 299000, starter_a: 49000 };

// ── Dates (UTC days) ─────────────────────────────────────────────────────────
const dayIso = (d: Date) => d.toISOString().slice(0, 10);
const today = dayIso(new Date());
const addMonths = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return dayIso(d);
};

// ── Helpers ──────────────────────────────────────────────────────────────────
async function newAccount(tag: string) {
  const { data: u, error } = await db.auth.admin.createUser({ email: `dodo-sim-${tag}-${stamp}@example.com`, email_confirm: true });
  if (error) throw error;
  const { data: accountId, error: aErr } = await db.rpc("billing_ensure_account", { p_user: u.user.id });
  if (aErr) throw aErr;
  const customerId = `cus_sim_${tag}_${stamp}`;
  await db.from("billing_accounts").update({ dodo_customer_id: customerId }).eq("id", accountId);
  created.push({ userId: u.user.id, accountId: accountId as string });
  return { accountId: accountId as string, customerId };
}

function fakeSub(id: string, customerId: string, productKey: string, recurring: number, over: Partial<DodoSubscription> = {}) {
  subs.set(id, {
    subscription_id: id,
    product_id: product(productKey),
    status: "active",
    customer: { customer_id: customerId },
    previous_billing_date: `${today}T00:00:00Z`,
    next_billing_date: `${addMonths(today, 1)}T00:00:00Z`,
    cancel_at_next_billing_date: false,
    recurring_pre_tax_amount: recurring,
    currency: "USD",
    metadata: {},
    ...over,
  });
}

function fakePayment(id: string, customerId: string, total: number, over: Partial<DodoPayment> = {}) {
  payments.set(id, { payment_id: id, status: "succeeded", total_amount: total, tax: 0, currency: "USD", customer: { customer_id: customerId }, metadata: {}, created_at: new Date().toISOString(), ...over });
}

async function account(accountId: string) {
  const { data } = await db.from("billing_accounts").select("plan, paid_plan, billing_cycle, paid_through, subscription_source, billing_review, billing_hold").eq("id", accountId).single();
  return data!;
}
async function liveTerms(accountId: string) {
  const { data } = await db.from("subscription_terms").select("id, plan, cycle, term_start, term_end, source, ref").eq("account_id", accountId).is("voided_at", null).eq("legacy", false).order("term_start");
  return data ?? [];
}
async function allowance(accountId: string) {
  await db.rpc("credits_ensure_grant", { p_org: accountId });
  const { data } = await db.rpc("credits_breakdown", { p_org: accountId });
  return Number((data as { allowance_remaining: number }[])[0]?.allowance_remaining ?? 0);
}
/** Moves an account one month into the past: its terms and credit cycles end today instead of in a month. */
async function timeTravelOneMonth(accountId: string) {
  for (const t of await liveTerms(accountId)) {
    await db.from("subscription_terms").update({ term_start: addMonths(t.term_start, -1), term_end: addMonths(t.term_end, -1) }).eq("id", t.id);
  }
  const { data: rows } = await db.from("credit_ledger").select("id, period_start").eq("account_id", accountId);
  for (const r of rows ?? []) await db.from("credit_ledger").update({ period_start: addMonths(r.period_start as string, -1) }).eq("id", r.id);
  const { data: acc } = await db.from("billing_accounts").select("paid_through").eq("id", accountId).single();
  if (acc?.paid_through) await db.from("billing_accounts").update({ paid_through: addMonths(acc.paid_through as string, -1) }).eq("id", accountId);
}

describe.skipIf(!RUN)("Dodo billing flow (real database, fake Dodo)", () => {
  beforeAll(async () => {
    db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    sync = await import("@/server/billing/dodo/sync");
    reconcile = (await import("@/server/billing/subscription")).reconcileAccountSubscription;
  });

  afterAll(async () => {
    for (const c of created) {
      await db.from("billing_accounts").delete().eq("id", c.accountId);
      await db.auth.admin.deleteUser(c.userId);
    }
  });

  describe("a new customer on Dodo", () => {
    let acc: { accountId: string; customerId: string };
    beforeAll(async () => {
      acc = await newAccount("new");
    });

    it("subscribes to Starter monthly: term, plan and credits", async () => {
      fakeSub("sub_a", acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m);
      fakePayment("pay_a1", acc.customerId, PRICE.starter_m, { subscription_id: "sub_a" });
      const out = await sync.ingestDodoPayment(db, "pay_a1", deps);
      expect(out).toMatchObject({ ok: true, result: "applied", kind: "plan" });
      expect(await account(acc.accountId)).toMatchObject({ plan: "starter", paid_plan: "starter", billing_cycle: "monthly", subscription_source: "dodo", paid_through: addMonths(today, 1) });
      expect(await liveTerms(acc.accountId)).toMatchObject([{ plan: "starter", term_start: today, term_end: addMonths(today, 1), source: "dodo" }]);
      expect(await allowance(acc.accountId)).toBe(490);
    });

    it("never applies the same payment twice", async () => {
      expect(await sync.ingestDodoPayment(db, "pay_a1", deps)).toMatchObject({ ok: true, result: "already_applied" });
      expect(await liveTerms(acc.accountId)).toHaveLength(1);
    });

    it("upgrades to Pro: same renewal date, plan switched, credits topped up", async () => {
      fakeSub("sub_a", acc.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m);
      await sync.syncDodoSubscription(db, "sub_a", deps);
      expect(await account(acc.accountId)).toMatchObject({ plan: "pro", paid_plan: "pro", paid_through: addMonths(today, 1) });
      expect(await liveTerms(acc.accountId)).toMatchObject([{ plan: "pro", term_start: today, term_end: addMonths(today, 1) }]);
      expect(await allowance(acc.accountId)).toBe(1290);
    });

    it("records the prorated upgrade charge without starting a new term", async () => {
      fakePayment("pay_a2", acc.customerId, 8000, { subscription_id: "sub_a" });
      expect(await sync.ingestDodoPayment(db, "pay_a2", deps)).toMatchObject({ ok: true, result: "applied", kind: "plan_change" });
      expect(await liveTerms(acc.accountId)).toHaveLength(1);
      expect(await allowance(acc.accountId)).toBe(1290);
    });

    it("schedules a downgrade without changing anything now", async () => {
      fakeSub("sub_a", acc.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m, { scheduled_change: { product_id: product("DODO_PRODUCT_STARTER_MONTHLY") } });
      await sync.syncDodoSubscription(db, "sub_a", deps);
      const { data: row } = await db.from("dodo_subscriptions").select("plan, scheduled_plan").eq("dodo_subscription_id", "sub_a").single();
      expect(row).toEqual({ plan: "pro", scheduled_plan: "starter" });
      expect((await account(acc.accountId)).plan).toBe("pro");
    });

    it("at renewal, the downgrade starts a Starter term with Starter credits", async () => {
      await timeTravelOneMonth(acc.accountId);
      fakeSub("sub_a", acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m);
      fakePayment("pay_a3", acc.customerId, PRICE.starter_m, { subscription_id: "sub_a" });
      expect(await sync.ingestDodoPayment(db, "pay_a3", deps)).toMatchObject({ ok: true, result: "applied", kind: "plan" });
      expect(await account(acc.accountId)).toMatchObject({ plan: "starter", paid_plan: "starter", paid_through: addMonths(today, 1) });
      const terms = await liveTerms(acc.accountId);
      expect(terms.at(-1)).toMatchObject({ plan: "starter", term_start: today, term_end: addMonths(today, 1) });
      expect(await allowance(acc.accountId)).toBe(490);
    });

    it("buys a +500 credit add-on once", async () => {
      fakePayment("pay_a4", acc.customerId, 3900, { product_cart: [{ product_id: product("DODO_PRODUCT_ADDON_CREDITS_500"), quantity: 1 }] });
      expect(await sync.ingestDodoPayment(db, "pay_a4", deps)).toMatchObject({ ok: true, result: "applied", kind: "addon" });
      expect(await sync.ingestDodoPayment(db, "pay_a4", deps)).toMatchObject({ ok: true, result: "already_applied" });
      const { data } = await db.from("credit_ledger").select("credits").eq("account_id", acc.accountId).eq("kind", "addon");
      expect(data).toEqual([{ credits: 500 }]);
    });

    it("a partial refund marks the payment and flags the account for staff, nothing clawed back", async () => {
      payments.get("pay_a4")!.refunds = [{ refund_id: "rfd_0", amount: 1000, status: "succeeded" }];
      await sync.recordDodoRefund(db, { paymentId: "pay_a4" }, deps);
      const { data } = await db.from("dodo_payments").select("status").eq("dodo_payment_id", "pay_a4").single();
      expect(data?.status).toBe("partially_refunded");
      expect(await account(acc.accountId)).toMatchObject({ plan: "starter", billing_review: true });
    });

    it("a full refund voids the term it bought and takes back that cycle's allowance", async () => {
      payments.get("pay_a3")!.refunds = [{ refund_id: "rfd_1", amount: PRICE.starter_m, status: "succeeded" }];
      await sync.recordDodoRefund(db, { paymentId: "pay_a3" }, deps);
      const { data } = await db.from("dodo_payments").select("status").eq("dodo_payment_id", "pay_a3").single();
      expect(data?.status).toBe("refunded");
      expect((await liveTerms(acc.accountId)).map((t) => t.ref)).not.toContain("pay_a3");
      expect((await account(acc.accountId)).plan).not.toBe("starter");
      expect(cancelledSubs).toContain("sub_a");
      // Retried webhook: nothing is taken twice.
      const before = await allowance(acc.accountId);
      await sync.recordDodoRefund(db, { paymentId: "pay_a3" }, deps);
      expect(await allowance(acc.accountId)).toBe(before);
    });

    it("ignores a payment from a customer we don't know", async () => {
      fakePayment("pay_x", "cus_stranger", 4900, { subscription_id: "sub_a" });
      expect(await sync.ingestDodoPayment(db, "pay_x", deps)).toEqual({ ok: false, reason: "not_ours" });
    });
  });

  describe("auto-renew", () => {
    it("turning it off is recorded; with no renewal the plan lapses to the free plan after grace", async () => {
      const acc = await newAccount("renew-off");
      fakeSub("sub_d", acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m);
      fakePayment("pay_d1", acc.customerId, PRICE.starter_m, { subscription_id: "sub_d" });
      await sync.ingestDodoPayment(db, "pay_d1", deps);

      fakeSub("sub_d", acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m, { cancel_at_next_billing_date: true });
      await sync.syncDodoSubscription(db, "sub_d", deps);
      const live = await sync.liveDodoSubscription(db, acc.accountId);
      expect(live).toMatchObject({ plan: "starter", cancel_at_next_billing_date: true });
      expect((await account(acc.accountId)).plan).toBe("starter");

      // Two months on: the paid month ended a month ago (past the 7-day grace) and Dodo ended the subscription.
      await timeTravelOneMonth(acc.accountId);
      await timeTravelOneMonth(acc.accountId);
      fakeSub("sub_d", acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m, { status: "cancelled", cancel_at_next_billing_date: true });
      await sync.syncDodoSubscription(db, "sub_d", deps);
      expect(await sync.liveDodoSubscription(db, acc.accountId)).toBeNull();
      const state = await reconcile(acc.accountId);
      expect(state?.status).toBe("expired");
      expect((await account(acc.accountId)).plan).toBe("trial");
    });

    it("a failed renewal keeps the plan during grace, and a late successful charge renews it", async () => {
      const acc = await newAccount("renew-fail");
      fakeSub("sub_e", acc.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m);
      fakePayment("pay_e1", acc.customerId, PRICE.pro_m, { subscription_id: "sub_e" });
      await sync.ingestDodoPayment(db, "pay_e1", deps);

      // The month is up today and the renewal charge failed.
      await timeTravelOneMonth(acc.accountId);
      fakeSub("sub_e", acc.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m, { status: "on_hold" });
      await sync.syncDodoSubscription(db, "sub_e", deps);
      expect(await sync.liveDodoSubscription(db, acc.accountId)).toMatchObject({ status: "on_hold" });
      expect((await reconcile(acc.accountId))?.status).not.toBe("expired");
      expect((await account(acc.accountId)).plan).toBe("pro");

      // The customer fixes their card; Dodo retries and the charge succeeds.
      fakeSub("sub_e", acc.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m, { status: "active" });
      fakePayment("pay_e2", acc.customerId, PRICE.pro_m, { subscription_id: "sub_e" });
      expect(await sync.ingestDodoPayment(db, "pay_e2", deps)).toMatchObject({ ok: true, result: "applied", kind: "plan" });
      expect(await account(acc.accountId)).toMatchObject({ plan: "pro", paid_through: addMonths(today, 1) });
      expect(await allowance(acc.accountId)).toBe(1290);
    });
  });

  describe("loopholes", () => {
    /** Puts the account's only term (and its credit cycle) at [end - 1 month, end), as a real monthly term would be. */
    async function placeMonthlyTermEndingOn(accountId: string, end: string) {
      const start = addMonths(end, -1);
      const [t] = await liveTerms(accountId);
      await db.from("subscription_terms").update({ term_start: start, term_end: end }).eq("id", t.id);
      const { data: rows } = await db.from("credit_ledger").select("id").eq("account_id", accountId);
      for (const r of rows ?? []) await db.from("credit_ledger").update({ period_start: start }).eq("id", r.id);
      await db.from("billing_accounts").update({ paid_through: end }).eq("id", accountId);
      return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
    }

    for (const daysLeft of [1, 0]) {
      it(`upgrading with ${daysLeft} day${daysLeft === 1 ? "" : "s"} left in the cycle adds only a prorated share of the extra credits`, async () => {
        const acc = await newAccount(`prorate-${daysLeft}`);
        fakeSub(`sub_p${daysLeft}`, acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m);
        fakePayment(`pay_p${daysLeft}`, acc.customerId, PRICE.starter_m, { subscription_id: `sub_p${daysLeft}` });
        await sync.ingestDodoPayment(db, `pay_p${daysLeft}`, deps);
        expect(await allowance(acc.accountId)).toBe(490);

        const end = dayIso(new Date(Date.parse(`${today}T00:00:00Z`) + daysLeft * 86_400_000));
        const cycleDays = await placeMonthlyTermEndingOn(acc.accountId, end);
        fakeSub(`sub_p${daysLeft}`, acc.customerId, "DODO_PRODUCT_ADVANCED_MONTHLY", 29900);
        await sync.syncDodoSubscription(db, `sub_p${daysLeft}`, deps);
        expect((await account(acc.accountId)).plan).toBe("advanced");

        const expected = 490 + Math.round(((2990 - 490) * daysLeft / cycleDays) * 100) / 100;
        expect(await allowance(acc.accountId)).toBeCloseTo(expected, 1);
        // Later grant checks must not "restore" the cycle to a full Advanced allowance.
        await db.rpc("credits_ensure_grant", { p_org: acc.accountId });
        expect(await allowance(acc.accountId)).toBeCloseTo(expected, 1);
        const { data: topups } = await db.from("credit_ledger").select("credits").eq("account_id", acc.accountId).like("ref", "upgrade:%");
        expect(topups).toHaveLength(1);
      });
    }

    it("an upgrade that replaces a waiting auto-renew cancels that subscription, so two never bill", async () => {
      const acc = await newAccount("replace-waiting");
      await db.rpc("subscription_apply_term", { p_org: acc.accountId, p_plan: "pro", p_cycle: "annual", p_months: 12, p_source: "manual", p_ref: "sim", p_from: addMonths(today, -3) });
      fakeSub("sub_w", acc.customerId, "DODO_PRODUCT_PRO_ANNUAL", 129000, { next_billing_date: `${addMonths(today, 9)}T00:00:00Z` });
      await sync.syncDodoSubscription(db, "sub_w", deps);
      expect(await sync.liveDodoSubscription(db, acc.accountId)).toMatchObject({ plan: "pro" });

      const cancelled: string[] = [];
      const withCancel = { ...deps, cancelSubscription: async (id: string) => { cancelled.push(id); } };
      fakeSub("sub_u", acc.customerId, "DODO_PRODUCT_ADVANCED_ANNUAL", PRICE.advanced_a, { next_billing_date: `${addMonths(today, 12)}T00:00:00Z`, metadata: { replace_term: "1" } });
      fakePayment("pay_u1", acc.customerId, PRICE.advanced_a, { subscription_id: "sub_u", metadata: { replace_term: "1" } });
      expect(await sync.ingestDodoPayment(db, "pay_u1", withCancel)).toMatchObject({ ok: true, result: "applied" });
      expect(cancelled).toEqual(["sub_w"]);
      const { data: w } = await db.from("dodo_subscriptions").select("status").eq("dodo_subscription_id", "sub_w").single();
      expect(w?.status).toBe("cancelled");
      expect((await account(acc.accountId)).plan).toBe("advanced");
    });

    it("a payment by another customer can't be credited to this account, whatever its metadata says", async () => {
      const victim = await newAccount("victim");
      const attacker = await newAccount("attacker");
      fakeSub("sub_v", victim.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m);
      fakePayment("pay_v1", victim.customerId, PRICE.pro_m, { subscription_id: "sub_v", metadata: { account_id: attacker.accountId } });
      await sync.ingestDodoPayment(db, "pay_v1", deps);
      expect((await account(attacker.accountId)).plan).toBe("trial");
      expect((await account(victim.accountId)).plan).toBe("pro");
    });

    it("a $0 (100% discounted) first payment buys nothing and goes to review", async () => {
      const acc = await newAccount("zero");
      fakeSub("sub_z", acc.customerId, "DODO_PRODUCT_ADVANCED_ANNUAL", PRICE.advanced_a);
      fakePayment("pay_z1", acc.customerId, 0, { subscription_id: "sub_z" });
      expect(await sync.ingestDodoPayment(db, "pay_z1", deps)).toEqual({ ok: false, reason: "rejected" });
      expect(await account(acc.accountId)).toMatchObject({ plan: "trial", billing_review: true });
      const { data } = await db.from("dodo_payments").select("status").eq("dodo_payment_id", "pay_z1").single();
      expect(data?.status).toBe("needs_review");
      // Staff re-running it doesn't apply it either.
      expect(await sync.ingestDodoPayment(db, "pay_z1", deps)).toEqual({ ok: false, reason: "rejected" });
    });

    it("a dispute holds the account; losing it takes the term back, winning another releases nothing early", async () => {
      const acc = await newAccount("dispute");
      fakeSub("sub_q", acc.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m);
      fakePayment("pay_q1", acc.customerId, PRICE.pro_m, { subscription_id: "sub_q" });
      // The dispute arrives before the payment webhook: the payment is applied first, then held.
      await sync.recordDodoDispute(db, "pay_q1", "opened", deps);
      expect(await account(acc.accountId)).toMatchObject({ plan: "pro", billing_hold: true });
      await sync.recordDodoDispute(db, "pay_q1", "lost", deps);
      expect(await account(acc.accountId)).toMatchObject({ plan: "trial", billing_hold: true });
      expect(await liveTerms(acc.accountId)).toHaveLength(0);
    });

    it("a dispute that is won lifts the hold", async () => {
      const acc = await newAccount("dispute-won");
      fakeSub("sub_r", acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m);
      fakePayment("pay_r1", acc.customerId, PRICE.starter_m, { subscription_id: "sub_r" });
      await sync.ingestDodoPayment(db, "pay_r1", deps);
      await sync.recordDodoDispute(db, "pay_r1", "opened", deps);
      expect((await account(acc.accountId)).billing_hold).toBe(true);
      await sync.recordDodoDispute(db, "pay_r1", "won", deps);
      expect(await account(acc.accountId)).toMatchObject({ plan: "starter", billing_hold: false });
    });

    /** Starter monthly bought today, then upgraded to Pro with its prorated charge recorded. */
    async function upgradedAccount(tag: string) {
      const acc = await newAccount(tag);
      const sub = `sub_${tag}`;
      fakeSub(sub, acc.customerId, "DODO_PRODUCT_STARTER_MONTHLY", PRICE.starter_m);
      fakePayment(`pay_${tag}_1`, acc.customerId, PRICE.starter_m, { subscription_id: sub });
      await sync.ingestDodoPayment(db, `pay_${tag}_1`, deps);
      fakeSub(sub, acc.customerId, "DODO_PRODUCT_PRO_MONTHLY", PRICE.pro_m);
      await sync.syncDodoSubscription(db, sub, deps);
      fakePayment(`pay_${tag}_2`, acc.customerId, 8000, { subscription_id: sub });
      expect(await sync.ingestDodoPayment(db, `pay_${tag}_2`, deps)).toMatchObject({ ok: true, kind: "plan_change" });
      expect(await account(acc.accountId)).toMatchObject({ plan: "pro" });
      expect(await allowance(acc.accountId)).toBe(1290);
      payments.get(`pay_${tag}_2`)!.refunds = [{ refund_id: `rfd_${tag}`, amount: 8000, status: "succeeded" }];
      return { ...acc, sub };
    }

    it("a full refund of an upgrade charge undoes the upgrade: lower plan, its credits, Dodo moved back", async () => {
      const acc = await upgradedAccount("upref");
      const reverted: [string, string][] = [];
      const withRevert = {
        ...deps,
        revertPlan: async (id: string, productId: string) => {
          reverted.push([id, productId]);
          subs.get(id)!.product_id = productId;
        },
      };
      await sync.recordDodoRefund(db, { paymentId: "pay_upref_2" }, withRevert);
      expect(await account(acc.accountId)).toMatchObject({ plan: "starter", paid_plan: "starter", subscription_source: "dodo", paid_through: addMonths(today, 1) });
      expect(await liveTerms(acc.accountId)).toMatchObject([{ plan: "starter", term_start: today, term_end: addMonths(today, 1), ref: "pay_upref_1" }]);
      expect(await allowance(acc.accountId)).toBe(490);
      expect(reverted).toEqual([[acc.sub, product("DODO_PRODUCT_STARTER_MONTHLY")]]);
      expect(cancelledSubs).not.toContain(acc.sub);
      // A lost chargeback on the same charge afterwards takes nothing twice and doesn't call Dodo again.
      await sync.recordDodoDispute(db, "pay_upref_2", "lost", withRevert);
      expect(await allowance(acc.accountId)).toBe(490);
      expect((await account(acc.accountId)).plan).toBe("starter");
      expect(reverted).toHaveLength(1);
    });

    it("if Dodo can't be moved back the upgrade stays undone, staff are told, and it isn't re-applied", async () => {
      const acc = await upgradedAccount("upfail");
      const failing = { ...deps, revertPlan: async () => { throw new Error("Dodo HTTP 503"); } };
      await sync.recordDodoRefund(db, { paymentId: "pay_upfail_2" }, failing);
      expect(await account(acc.accountId)).toMatchObject({ plan: "starter", billing_review: true });
      const { data } = await db.from("billing_accounts").select("billing_review_reason").eq("id", acc.accountId).single();
      expect(data?.billing_review_reason).toContain("not moved back");
      // Dodo still reports Pro: a subscription webhook must not hand the upgrade back for free.
      await sync.syncDodoSubscription(db, acc.sub, deps);
      expect((await account(acc.accountId)).plan).toBe("starter");
      expect(await allowance(acc.accountId)).toBe(490);
    });

    it("a payment that has not succeeded applies nothing", async () => {
      const acc = await newAccount("unpaid");
      fakeSub("sub_n", acc.customerId, "DODO_PRODUCT_ADVANCED_MONTHLY", 29900);
      fakePayment("pay_n1", acc.customerId, 29900, { subscription_id: "sub_n", status: "processing" });
      expect(await sync.ingestDodoPayment(db, "pay_n1", deps)).toEqual({ ok: false, reason: "not_paid" });
      expect((await account(acc.accountId)).plan).toBe("trial");
    });
  });

  describe("what a signed-in customer can do directly against the database", () => {
    let user: SupabaseClient;
    let mine: { accountId: string };
    let someoneElse: { accountId: string };
    beforeAll(async () => {
      const password = `Sim-${stamp}-pw!`;
      const email = `dodo-sim-rls-${stamp}@example.com`;
      const { data: u, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      const { data: accountId } = await db.rpc("billing_ensure_account", { p_user: u.user.id });
      await db.from("billing_accounts").update({ billing_notes: "staff only: suspected abuse", billing_review: true, billing_review_reason: "staff only" }).eq("id", accountId);
      created.push({ userId: u.user.id, accountId: accountId as string });
      mine = { accountId: accountId as string };
      someoneElse = await newAccount("rls-other");
      user = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
      const { error: signInErr } = await user.auth.signInWithPassword({ email, password });
      if (signInErr) throw signInErr;
    });

    it("reads their own plan, but not staff notes, review flags or the Dodo customer id", async () => {
      const ok = await user.from("billing_accounts").select("plan, paid_through").eq("id", mine.accountId).single();
      expect(ok.error).toBeNull();
      expect(ok.data?.plan).toBe("trial");
      for (const col of ["billing_notes", "billing_review", "billing_review_reason", "dodo_customer_id"]) {
        const r = await user.from("billing_accounts").select(col).eq("id", mine.accountId);
        expect(r.error?.code, col).toBe("42501");
      }
    });

    it("can't see another customer's billing account", async () => {
      const r = await user.from("billing_accounts").select("plan").eq("id", someoneElse.accountId);
      expect(r.data ?? []).toHaveLength(0);
    });

    it("can't give themselves a plan, credits, a term or a payment", async () => {
      await user.from("billing_accounts").update({ plan: "advanced", paid_plan: "advanced" }).eq("id", mine.accountId);
      expect((await account(mine.accountId)).plan).toBe("trial");
      const ledger = await user.from("credit_ledger").insert({ account_id: mine.accountId, period_start: today, kind: "addon", credits: 100000 });
      expect(ledger.error).not.toBeNull();
      const term = await user.from("subscription_terms").insert({ account_id: mine.accountId, plan: "advanced", cycle: "annual", months: 12, term_start: today, term_end: addMonths(today, 12), source: "dodo" });
      expect(term.error).not.toBeNull();
      const pay = await user.from("dodo_payments").insert({ account_id: mine.accountId, dodo_payment_id: `pay_fake_${stamp}`, kind: "plan", plan: "advanced", cycle: "annual" });
      expect(pay.error).not.toBeNull();
      const calls: [string, Record<string, unknown>][] = [
        ["subscription_apply_term", { p_org: mine.accountId, p_plan: "advanced", p_cycle: "annual", p_months: 12, p_source: "manual" }],
        ["dodo_sync_plan", { p_account: mine.accountId, p_plan: "advanced", p_cycle: "annual" }],
        ["credits_ensure_grant", { p_org: mine.accountId }],
      ];
      for (const [fn, args] of calls) {
        const r = await user.rpc(fn, args);
        expect(r.error?.code, fn).toBe("42501");
      }
      expect((await account(mine.accountId)).plan).toBe("trial");
      const { data: addons } = await db.from("credit_ledger").select("id").eq("account_id", mine.accountId).eq("kind", "addon");
      expect(addons ?? []).toHaveLength(0);
    });
  });

  describe("a customer whose plan was granted by staff (not paid through Dodo)", () => {
    it("upgrading replaces the old term from today", async () => {
      const acc = await newAccount("legacy-up");
      await db.rpc("subscription_apply_term", { p_org: acc.accountId, p_plan: "pro", p_cycle: "annual", p_months: 12, p_source: "manual", p_ref: "sim", p_from: addMonths(today, -2) });
      expect((await account(acc.accountId)).plan).toBe("pro");

      fakeSub("sub_b", acc.customerId, "DODO_PRODUCT_ADVANCED_ANNUAL", PRICE.advanced_a, { next_billing_date: `${addMonths(today, 12)}T00:00:00Z`, metadata: { replace_term: "1" } });
      fakePayment("pay_b1", acc.customerId, PRICE.advanced_a, { subscription_id: "sub_b", metadata: { replace_term: "1" } });
      expect(await sync.ingestDodoPayment(db, "pay_b1", deps)).toMatchObject({ ok: true, result: "applied", kind: "plan" });

      expect(await account(acc.accountId)).toMatchObject({ plan: "advanced", paid_plan: "advanced", billing_cycle: "annual", subscription_source: "dodo", paid_through: addMonths(today, 12) });
      expect(await liveTerms(acc.accountId)).toMatchObject([
        { plan: "pro", source: "manual", term_start: addMonths(today, -2), term_end: today },
        { plan: "advanced", source: "dodo", term_start: today, term_end: addMonths(today, 12) },
      ]);
      expect(await allowance(acc.accountId)).toBe(2990);
    });

    it("downgrading changes nothing until the old term ends, then starts the lower plan", async () => {
      const acc = await newAccount("legacy-down");
      await db.rpc("subscription_apply_term", { p_org: acc.accountId, p_plan: "pro", p_cycle: "annual", p_months: 12, p_source: "manual", p_ref: "sim", p_from: addMonths(today, -11) });
      // Dodo created the subscription with trial days up to the term's end: no payment yet.
      fakeSub("sub_c", acc.customerId, "DODO_PRODUCT_STARTER_ANNUAL", PRICE.starter_a, { next_billing_date: `${addMonths(today, 1)}T00:00:00Z` });
      await sync.syncDodoSubscription(db, "sub_c", deps);
      expect(await account(acc.accountId)).toMatchObject({ plan: "pro", paid_plan: "pro", subscription_source: "manual" });

      await timeTravelOneMonth(acc.accountId);
      fakeSub("sub_c", acc.customerId, "DODO_PRODUCT_STARTER_ANNUAL", PRICE.starter_a, { next_billing_date: `${addMonths(today, 12)}T00:00:00Z` });
      fakePayment("pay_c1", acc.customerId, PRICE.starter_a, { subscription_id: "sub_c" });
      expect(await sync.ingestDodoPayment(db, "pay_c1", deps)).toMatchObject({ ok: true, result: "applied", kind: "plan" });
      expect(await account(acc.accountId)).toMatchObject({ plan: "starter", paid_plan: "starter", subscription_source: "dodo", paid_through: addMonths(today, 12) });
      expect(await allowance(acc.accountId)).toBe(490);
    });
  });
});
