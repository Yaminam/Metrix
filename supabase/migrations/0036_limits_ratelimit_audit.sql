-- 1. Plan limits enforced by the database, not just by server actions. Before
-- this, a customer calling the API directly with their own session could add
-- prompts, brands or engines past their plan. Triggers only guard INSERTs, so
-- an org that was downgraded keeps what it already has (run-time caps in
-- execute.ts stop it spending on the excess).

create or replace function enforce_prompt_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_max int; v_count int;
begin
  select org_id into v_org from projects where id = new.project_id;
  if v_org is null then return new; end if;
  select pl.max_prompts into v_max from plan_limits pl join orgs o on o.plan = pl.plan where o.id = v_org;
  if v_max is null then return new; end if;
  select count(*) into v_count from prompts pr join projects pj on pj.id = pr.project_id where pj.org_id = v_org;
  if v_count >= v_max then
    raise exception 'plan_limit_prompts: your plan allows up to % prompts across all brands', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger prompts_plan_limit before insert on prompts for each row execute function enforce_prompt_limit();

create or replace function enforce_project_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_max int; v_count int;
begin
  select pl.max_projects into v_max from plan_limits pl join orgs o on o.plan = pl.plan where o.id = new.org_id;
  if v_max is null then return new; end if;
  select count(*) into v_count from projects where org_id = new.org_id;
  if v_count >= v_max then
    raise exception 'plan_limit_projects: your plan allows up to % brand(s)', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger projects_plan_limit before insert on projects for each row execute function enforce_project_limit();

create or replace function enforce_engine_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_max int; v_count int;
begin
  -- BEFORE INSERT fires even for ON CONFLICT re-inserts; an engine that is already enabled is not "adding one".
  if exists (select 1 from project_engines where project_id = new.project_id and engine_id = new.engine_id) then
    return new;
  end if;
  select org_id into v_org from projects where id = new.project_id;
  if v_org is null then return new; end if;
  select pl.max_engines_per_project into v_max from plan_limits pl join orgs o on o.plan = pl.plan where o.id = v_org;
  if v_max is null then return new; end if;
  select count(*) into v_count from project_engines where project_id = new.project_id;
  if v_count >= v_max then
    raise exception 'plan_limit_engines: your plan allows up to % engines per brand', v_max using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger project_engines_plan_limit before insert on project_engines for each row execute function enforce_engine_limit();

-- 2. Small atomic rate limiter used by public forms and auth actions.
create table rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 0
);
alter table rate_limits enable row level security;

create or replace function rate_limit_hit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_hits int;
begin
  insert into rate_limits (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when rate_limits.window_start < now() - make_interval(secs => p_window_seconds) then 1 else rate_limits.hits + 1 end,
    window_start = case when rate_limits.window_start < now() - make_interval(secs => p_window_seconds) then now() else rate_limits.window_start end
  returning hits into v_hits;
  return v_hits <= p_max;
end $$;
revoke all on function rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function rate_limit_hit(text, int, int) to service_role;

-- 3. Request context on admin audit rows.
alter table admin_audit_log add column ip text, add column user_agent text, add column request_id text;

-- 4. Daily counts for the staff analytics charts.
create or replace function staff_daily_counts(p_days int) returns table (day date, signups bigint, orgs bigint, checks bigint)
language sql security definer set search_path = public, auth as $$
  with d as (select generate_series(current_date - (p_days - 1), current_date, interval '1 day')::date as day)
  select d.day,
    (select count(*) from auth.users u where u.created_at::date = d.day),
    (select count(*) from orgs o where o.created_at::date = d.day),
    (select count(*) from checks c where c.run_at >= d.day and c.run_at < d.day + 1)
  from d order by d.day
$$;
revoke all on function staff_daily_counts(int) from public, anon, authenticated;
grant execute on function staff_daily_counts(int) to service_role;
