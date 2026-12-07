-- Brand Index: names staff marked "Not a brand" for a niche (Razorpay, Tally, Zapier in CRM software) are
-- remembered, so later runs neither flag nor rank them. Stored as shown to staff; the app compares them by
-- compactName (src/lib/analysis/brands.ts), so casing, spacing and legal suffixes don't matter. Idempotent.
alter table index_niches add column if not exists ignored_names text[] not null default '{}';
