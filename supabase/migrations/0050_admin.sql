-- Admin spend reporting: per-org cost, daily cost, and cost-per-credit calibration.
-- Service role only (staff pages use the service client).

create or replace function admin_spend_by_org(p_from timestamptz, p_limit int default 10)
returns table (org_id uuid, org_name text, plan text, answers bigint, cost_usd numeric, credits numeric)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.plan::text, count(*), coalesce(sum(c.cost_usd), 0), coalesce(sum(c.credits), 0)
  from checks c
  join prompts p on p.id = c.prompt_id
  join projects pr on pr.id = p.project_id
  join orgs o on o.id = pr.org_id
  where c.run_at >= p_from and c.status = 'success'
  group by o.id, o.name, o.plan
  order by coalesce(sum(c.cost_usd), 0) desc
  limit greatest(p_limit, 1)
$$;
revoke all on function admin_spend_by_org(timestamptz, int) from public, anon, authenticated;
grant execute on function admin_spend_by_org(timestamptz, int) to service_role;

create or replace function admin_spend_daily(p_from timestamptz)
returns table (day date, answers bigint, cost_usd numeric)
language sql stable security definer set search_path = public as $$
  select (c.run_at at time zone 'UTC')::date, count(*), coalesce(sum(c.cost_usd), 0)
  from checks c where c.run_at >= p_from and c.status = 'success'
  group by 1 order by 1
$$;
revoke all on function admin_spend_daily(timestamptz) from public, anon, authenticated;
grant execute on function admin_spend_daily(timestamptz) to service_role;

-- Real cost per credit charged, to compare with the assumed $0.01.
create or replace function admin_cost_calibration(p_from timestamptz)
returns table (answers bigint, cost_usd numeric, credits numeric)
language sql stable security definer set search_path = public as $$
  select count(*), coalesce(sum(c.cost_usd), 0), coalesce(sum(c.credits), 0)
  from checks c where c.run_at >= p_from and c.status = 'success' and c.credits > 0
$$;
revoke all on function admin_cost_calibration(timestamptz) from public, anon, authenticated;
grant execute on function admin_cost_calibration(timestamptz) to service_role;
