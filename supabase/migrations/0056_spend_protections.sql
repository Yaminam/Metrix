-- Margin protections:
--   1. Free-trial abuse: a flag on orgs, a hashed record of trial grants, and a
--      credits_ensure_grant that gives a blocked trial org no credits.
--   2. One active run per brand, enforced by the database.
-- Idempotent: safe to run twice.

-- ── 1. Trial abuse ───────────────────────────────────────────────────────
alter table orgs add column if not exists trial_credits_blocked boolean not null default false;

-- Only the server (service role) may change the flag. Members cannot touch it:
-- orgs already limits client updates to (name) and inserts to (id, name, slug).
revoke update (trial_credits_blocked) on orgs from authenticated, anon;

create table if not exists trial_grants (
  id uuid primary key default gen_random_uuid(),
  -- sha256 of the normalised email plus a server-side salt. The address itself is never stored here.
  identity_hash text not null,
  ip_hash text,
  org_id uuid references orgs(id) on delete set null,
  allowed boolean not null,
  -- 'duplicate_identity' | 'ip_limit' | 'disposable' when not allowed
  reason text,
  created_at timestamptz not null default now()
);

-- One person, one allowed trial grant. A concurrent second attempt hits this index.
create unique index if not exists trial_grants_one_allowed_per_identity on trial_grants (identity_hash) where allowed;
create index if not exists trial_grants_identity_idx on trial_grants (identity_hash);
create index if not exists trial_grants_ip_idx on trial_grants (ip_hash, created_at desc) where ip_hash is not null;
create index if not exists trial_grants_org_idx on trial_grants (org_id);

alter table trial_grants enable row level security;
-- No policies: nobody but the service role reads or writes this table.
revoke all on trial_grants from public, anon, authenticated;
grant select, insert, update, delete on trial_grants to service_role;

-- Same as 0047, except a blocked trial org receives a zero allowance.
create or replace function credits_ensure_grant(p_org uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare v_period date; v_credits int; v_bal numeric; v_blocked boolean; v_plan text;
begin
  select credit_period_start(p_org) into v_period;
  select pl.credits_per_month, o.trial_credits_blocked, o.plan
    into v_credits, v_blocked, v_plan
    from orgs o join plan_limits pl on pl.plan = o.plan where o.id = p_org;
  if v_period is null then return 0; end if;
  if v_plan = 'trial' and coalesce(v_blocked, false) then v_credits := 0; end if;
  insert into credit_ledger (org_id, period_start, kind, credits, note)
    values (p_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
    on conflict (org_id, period_start) where kind = 'grant' do nothing;
  select coalesce(sum(credits), 0) into v_bal from credit_ledger where org_id = p_org and period_start = v_period;
  return v_bal;
end $$;

revoke all on function credits_ensure_grant(uuid) from public, anon, authenticated;
grant execute on function credits_ensure_grant(uuid) to service_role;

-- ── 2. One active run per brand ──────────────────────────────────────────
-- If duplicates already exist (older builds allowed them), keep the newest and
-- fail the rest so the index can be created. Each failed run is settled at what
-- its successful answers really cost, which also releases its held credits.
do $$
declare r record;
begin
  for r in
    select id, org_id from (
      select id, org_id, row_number() over (partition by project_id order by created_at desc) as rn
      from runs where status in ('queued', 'running')
    ) t where t.rn > 1
  loop
    update check_jobs set status = 'failed', error = 'Superseded by a newer run for this brand.', finished_at = now()
      where run_id = r.id and status in ('pending', 'running');
    perform credits_settle(r.org_id, r.id, coalesce((select sum(c.credits) from checks c where c.run_id = r.id and c.status = 'success'), 0));
    update runs set status = 'failed', error = coalesce(error, 'Superseded by a newer run for this brand.'), finished_at = coalesce(finished_at, now())
      where id = r.id;
  end loop;
end $$;

create unique index if not exists runs_one_active_per_project on runs (project_id) where status in ('queued', 'running');

-- ── 3. Calibration by engine (admin only) ────────────────────────────────
-- Real cost and credits per engine over a window, to compare with the per-answer estimates.
create or replace function admin_calibration_by_engine(p_from timestamptz)
returns table (engine_id text, answers bigint, cost_usd numeric, credits numeric)
language sql stable security definer set search_path = public as $$
  select c.engine_id, count(*), coalesce(sum(c.cost_usd), 0), coalesce(sum(c.credits), 0)
  from checks c
  where c.run_at >= p_from and c.status = 'success' and c.credits > 0
  group by c.engine_id
$$;
revoke all on function admin_calibration_by_engine(timestamptz) from public, anon, authenticated;
grant execute on function admin_calibration_by_engine(timestamptz) to service_role;
