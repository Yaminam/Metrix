-- On-demand runs, run credits, search-backed answers, sources and brand discovery.
-- Runs happen only when a customer clicks Run; nothing here schedules work.
-- Everything is additive so the currently deployed app keeps working.

-- ---------------------------------------------------------------------------
-- Plans: credits, priority prompts, all five engines on paid plans
-- ---------------------------------------------------------------------------
alter table plan_limits add column if not exists credits_per_month int not null default 0;
alter table plan_limits add column if not exists priority_prompts int not null default 0;

update plan_limits set max_prompts = 5,   max_engines_per_project = 1, allowed_engines = array['chatgpt'], credits_per_month = 20,   priority_prompts = 0  where plan = 'trial';
update plan_limits set max_prompts = 50,  max_engines_per_project = 5, allowed_engines = null,             credits_per_month = 490,  priority_prompts = 10 where plan = 'starter';
update plan_limits set max_prompts = 150, max_engines_per_project = 5, allowed_engines = null,             credits_per_month = 1290, priority_prompts = 25 where plan = 'pro';
update plan_limits set max_prompts = 350, max_engines_per_project = 5, allowed_engines = null,             credits_per_month = 2990, priority_prompts = 60 where plan = 'advanced';

-- ---------------------------------------------------------------------------
-- Prompt labels (topics, intent, branded, priority)
-- ---------------------------------------------------------------------------
create table if not exists topics (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 200),
  created_at timestamptz not null default now(),
  unique (project_id, name)
);
alter table topics enable row level security;
create policy "topics_select_members" on topics for select to authenticated using (is_org_member(org_id_for_project(project_id)));
create policy "topics_write_members" on topics for all to authenticated
  using (is_org_member(org_id_for_project(project_id))) with check (is_org_member(org_id_for_project(project_id)));

alter table prompts add column if not exists topic_id uuid references topics(id) on delete set null;
alter table prompts add column if not exists intent text check (intent in ('informational', 'commercial', 'transactional'));
alter table prompts add column if not exists is_branded boolean not null default false;
alter table prompts add column if not exists is_priority boolean not null default false;

-- Priority prompts are capped by plan, enforced here so no client can bypass it.
create or replace function enforce_priority_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_plan text; v_max int; v_count int;
begin
  if not new.is_priority then return new; end if;
  select org_id into v_org from projects where id = new.project_id;
  select o.plan into v_plan from orgs o where o.id = v_org;
  select pl.priority_prompts into v_max from plan_limits pl where pl.plan = v_plan;
  select count(*) into v_count from prompts where project_id = new.project_id and is_priority and id is distinct from new.id;
  if v_max is not null and v_count >= v_max then
    raise exception 'plan_limit_priority: your plan allows % priority prompts. Upgrade to add more.', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists prompts_priority_limit on prompts;
create trigger prompts_priority_limit before insert or update of is_priority on prompts
  for each row execute function enforce_priority_limit();

-- ---------------------------------------------------------------------------
-- Runs and their jobs (a run starts only on a customer's click)
-- ---------------------------------------------------------------------------
create table if not exists runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  org_id uuid not null references orgs(id) on delete cascade,
  created_by uuid,
  kind text not null check (kind in ('quick', 'standard', 'full', 'small')),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  total_jobs int not null default 0,
  done_jobs int not null default 0,
  failed_jobs int not null default 0,
  credits_reserved numeric not null default 0,
  credits_used numeric not null default 0,
  cost_usd numeric not null default 0,
  error text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists runs_project_idx on runs (project_id, created_at desc);
create index if not exists runs_org_idx on runs (org_id, created_at desc);
create index if not exists runs_status_idx on runs (status) where status in ('queued', 'running');
alter table runs enable row level security;
create policy "runs_select_members" on runs for select to authenticated using (is_org_member(org_id));

create table if not exists check_jobs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references runs(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  prompt_id uuid not null references prompts(id) on delete cascade,
  engine_id text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
  attempts int not null default 0,
  error text,
  locked_at timestamptz,
  check_id uuid,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists check_jobs_run_idx on check_jobs (run_id, status);
create index if not exists check_jobs_pending_idx on check_jobs (status, locked_at) where status in ('pending', 'running');
alter table check_jobs enable row level security; -- service role only

-- ---------------------------------------------------------------------------
-- Search-backed answers: extra facts kept on each check
-- ---------------------------------------------------------------------------
alter table checks add column if not exists run_id uuid references runs(id) on delete set null;
alter table checks add column if not exists web_search boolean not null default false;
alter table checks add column if not exists model text;
alter table checks add column if not exists search_queries jsonb not null default '[]'::jsonb;
alter table checks add column if not exists tokens_in int;
alter table checks add column if not exists tokens_out int;
alter table checks add column if not exists search_cost_usd numeric not null default 0;
alter table checks add column if not exists analysis_cost_usd numeric not null default 0;
alter table checks add column if not exists credits numeric not null default 0;
create index if not exists checks_run_idx on checks (run_id);

-- ---------------------------------------------------------------------------
-- Credits: an append-only ledger per org
-- kinds: grant (plan allowance), topup (purchased), reserve (held for a run),
--        release (reserve returned), debit (actual use), refund (failed answer)
-- balance = sum(credits) for the period
-- ---------------------------------------------------------------------------
create table if not exists credit_ledger (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  period_start date not null,
  kind text not null check (kind in ('grant', 'topup', 'reserve', 'release', 'debit', 'refund')),
  credits numeric not null,
  run_id uuid references runs(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists credit_ledger_org_idx on credit_ledger (org_id, period_start);
create unique index if not exists credit_ledger_one_grant on credit_ledger (org_id, period_start) where kind = 'grant';
alter table credit_ledger enable row level security;
create policy "credit_ledger_select_members" on credit_ledger for select to authenticated using (is_org_member(org_id));

-- Start of the credit period: the calendar month for paid plans, and a single
-- period (the org's creation day) for the trial so the trial grant is one-time.
create or replace function credit_period_start(p_org uuid) returns date
language sql stable security definer set search_path = public as $$
  select case when o.plan = 'trial' then o.created_at::date else date_trunc('month', now())::date end
  from orgs o where o.id = p_org
$$;

-- Makes sure the current period has its grant, and returns the balance.
create or replace function credits_ensure_grant(p_org uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare v_period date; v_credits int; v_bal numeric;
begin
  select credit_period_start(p_org) into v_period;
  select pl.credits_per_month into v_credits from orgs o join plan_limits pl on pl.plan = o.plan where o.id = p_org;
  if v_period is null then return 0; end if;
  insert into credit_ledger (org_id, period_start, kind, credits, note)
    values (p_org, v_period, 'grant', coalesce(v_credits, 0), 'plan allowance')
    on conflict (org_id, period_start) where kind = 'grant' do nothing;
  select coalesce(sum(credits), 0) into v_bal from credit_ledger where org_id = p_org and period_start = v_period;
  return v_bal;
end $$;

create or replace function credits_balance(p_org uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(l.credits), 0) from credit_ledger l where l.org_id = p_org and l.period_start = credit_period_start(p_org)
$$;

-- Holds credits for a run. Returns false (and holds nothing) if there is not enough.
create or replace function credits_reserve(p_org uuid, p_run uuid, p_credits numeric) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_bal numeric; v_period date;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || p_org::text));
  v_bal := credits_ensure_grant(p_org);
  v_period := credit_period_start(p_org);
  if p_credits <= 0 or v_bal < p_credits then return false; end if;
  insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_period, 'reserve', -p_credits, p_run, 'held for run');
  update runs set credits_reserved = p_credits where id = p_run;
  return true;
end $$;

-- Ends a run: returns what was held and charges what was actually used.
-- Idempotent: a run settles only once.
create or replace function credits_settle(p_org uuid, p_run uuid, p_actual numeric) returns void
language plpgsql security definer set search_path = public as $$
declare v_held numeric; v_period date;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || p_org::text));
  if exists (select 1 from credit_ledger where run_id = p_run and kind in ('release', 'debit')) then return; end if;
  select credit_period_start(p_org) into v_period;
  select coalesce(-sum(credits), 0) into v_held from credit_ledger where run_id = p_run and kind = 'reserve';
  if v_held > 0 then
    insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_period, 'release', v_held, p_run, 'run hold released');
  end if;
  if p_actual > 0 then
    insert into credit_ledger (org_id, period_start, kind, credits, run_id, note) values (p_org, v_period, 'debit', -p_actual, p_run, 'run usage');
  end if;
  update runs set credits_used = greatest(p_actual, 0) where id = p_run;
end $$;

revoke all on function credit_period_start(uuid), credits_ensure_grant(uuid), credits_balance(uuid), credits_reserve(uuid, uuid, numeric), credits_settle(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function credit_period_start(uuid), credits_ensure_grant(uuid), credits_balance(uuid), credits_reserve(uuid, uuid, numeric), credits_settle(uuid, uuid, numeric) to service_role;

-- ---------------------------------------------------------------------------
-- Sources and brand discovery
-- ---------------------------------------------------------------------------
create table if not exists check_sources (
  id uuid primary key default gen_random_uuid(),
  check_id uuid not null references checks(id) on delete cascade,
  url text not null,
  domain text not null,
  title text,
  url_type text,
  domain_type text,
  position int,
  created_at timestamptz not null default now()
);
create index if not exists check_sources_check_idx on check_sources (check_id);
create index if not exists check_sources_domain_idx on check_sources (domain);
alter table check_sources enable row level security;
create policy "check_sources_select_members" on check_sources for select to authenticated using (is_org_member(org_id_for_check(check_id)));

create table if not exists brands (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  domain text,
  kind text not null default 'discovered' check (kind in ('own', 'competitor', 'discovered')),
  aliases text[] not null default '{}',
  created_at timestamptz not null default now()
);
create unique index if not exists brands_project_name_key on brands (project_id, lower(name));
create index if not exists brands_project_domain_idx on brands (project_id, domain);
alter table brands enable row level security;
create policy "brands_select_members" on brands for select to authenticated using (is_org_member(org_id_for_project(project_id)));
create policy "brands_write_members" on brands for all to authenticated
  using (is_org_member(org_id_for_project(project_id))) with check (is_org_member(org_id_for_project(project_id)));

create table if not exists check_brands (
  id uuid primary key default gen_random_uuid(),
  check_id uuid not null references checks(id) on delete cascade,
  brand_id uuid not null references brands(id) on delete cascade,
  position int,
  sentiment text check (sentiment in ('positive', 'neutral', 'negative')),
  mentions int not null default 1,
  snippet text,
  created_at timestamptz not null default now(),
  unique (check_id, brand_id)
);
create index if not exists check_brands_brand_idx on check_brands (brand_id);
alter table check_brands enable row level security;
create policy "check_brands_select_members" on check_brands for select to authenticated using (is_org_member(org_id_for_check(check_id)));

-- Cached classification of a domain (corporate, ugc, editorial, reference, institutional, review).
create table if not exists domain_types (
  domain text primary key,
  type text not null,
  source text not null default 'rule' check (source in ('rule', 'llm')),
  updated_at timestamptz not null default now()
);
alter table domain_types enable row level security;
create policy "domain_types_select_all" on domain_types for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- Platform settings (spend cap, pause switch) and spend reporting. Service role only.
-- ---------------------------------------------------------------------------
create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table app_settings enable row level security;

insert into app_settings (key, value) values
  ('spend', '{"monthly_cap_usd": 150, "paused": false}'::jsonb)
on conflict (key) do nothing;

create or replace function provider_spend(p_from timestamptz) returns table (engine_id text, answers bigint, cost_usd numeric)
language sql stable security definer set search_path = public as $$
  select c.engine_id::text, count(*), coalesce(sum(c.cost_usd), 0)
  from checks c where c.run_at >= p_from and c.status = 'success' group by c.engine_id
$$;
revoke all on function provider_spend(timestamptz) from public, anon, authenticated;
grant execute on function provider_spend(timestamptz) to service_role;
