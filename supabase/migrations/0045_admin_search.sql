-- Server-side search for the admin panel, so list pages stay fast with
-- thousands of rows: filtering, sorting, paging and totals all happen in SQL.
-- Callable only by the service role (staff pages), never by customers.

create or replace function staff_search_checks(
  p_q text, p_org uuid, p_engine text, p_status text,
  p_from timestamptz, p_to timestamptz, p_sort text, p_limit int, p_offset int
) returns table (
  id uuid, run_at timestamptz, engine_id text, status text, cost_usd numeric,
  prompt_text text, brand_name text, project_id uuid, org_id uuid, org_name text,
  total bigint, total_errors bigint, total_cost numeric
) language sql stable security definer set search_path = public as $$
  with f as (
    select c.id, c.run_at, c.engine_id::text as engine_id, c.status::text as status, c.cost_usd,
           p.text as prompt_text, pr.brand_name, pr.id as project_id, o.id as org_id, o.name as org_name
    from checks c
    join prompts p on p.id = c.prompt_id
    join projects pr on pr.id = p.project_id
    join orgs o on o.id = pr.org_id
    where (p_org is null or o.id = p_org)
      and (p_engine is null or c.engine_id::text = p_engine)
      and (p_status is null or c.status::text = p_status)
      and (p_from is null or c.run_at >= p_from)
      and (p_to is null or c.run_at <= p_to)
      and (coalesce(p_q, '') = '' or o.name ilike '%' || p_q || '%' or pr.brand_name ilike '%' || p_q || '%' or p.text ilike '%' || p_q || '%')
  ), agg as (
    select count(*) as total, count(*) filter (where status = 'error') as total_errors, coalesce(sum(cost_usd), 0) as total_cost from f
  )
  select f.id, f.run_at, f.engine_id, f.status, f.cost_usd, f.prompt_text, f.brand_name, f.project_id, f.org_id, f.org_name,
         agg.total, agg.total_errors, agg.total_cost
  from f cross join agg
  order by (case when p_sort = 'cost' then f.cost_usd end) desc nulls last, f.run_at desc
  limit greatest(p_limit, 1) offset greatest(p_offset, 0)
$$;
revoke all on function staff_search_checks(text, uuid, text, text, timestamptz, timestamptz, text, int, int) from public, anon, authenticated;
grant execute on function staff_search_checks(text, uuid, text, text, timestamptz, timestamptz, text, int, int) to service_role;

-- One row per user with their best plan and whether they are staff or paying.
create or replace function staff_list_users(
  p_q text, p_tab text, p_plan text, p_admins text[], p_sort text, p_dir text, p_limit int, p_offset int
) returns table (
  id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, confirmed boolean,
  best_plan text, is_admin boolean, orgs jsonb, total bigint
) language sql stable security definer set search_path = public, auth as $$
  with base as (
    select u.id, u.email::text as email, u.created_at, u.last_sign_in_at, (u.email_confirmed_at is not null) as confirmed,
           coalesce(array_agg(o.plan::text) filter (where o.id is not null), '{}') as plans,
           coalesce(jsonb_agg(jsonb_build_object('name', o.name, 'role', m.role, 'plan', o.plan)) filter (where o.id is not null), '[]'::jsonb) as orgs,
           (lower(u.email) = any (select lower(a) from unnest(coalesce(p_admins, '{}')) a)) as is_admin
    from auth.users u
    left join org_members m on m.user_id = u.id
    left join orgs o on o.id = m.org_id
    group by u.id
  ), f as (
    select b.*,
           (select x from unnest(b.plans) x order by case x when 'advanced' then 3 when 'pro' then 2 when 'starter' then 1 else 0 end desc limit 1) as best_plan,
           exists (select 1 from unnest(b.plans) x where x <> 'trial') as paying
    from base b
    where (coalesce(p_q, '') = '' or b.email ilike '%' || p_q || '%' or b.id::text = p_q)
  ), g as (
    select * from f
    where (p_plan is null or p_plan = any (plans))
      and (case coalesce(p_tab, 'all')
             when 'admins' then is_admin
             when 'paying' then paying
             when 'free' then (not is_admin and not paying)
             else true end)
  )
  select g.id, g.email, g.created_at, g.last_sign_in_at, g.confirmed, g.best_plan, g.is_admin, g.orgs, (select count(*) from g)
  from g
  order by
    (case when p_sort = 'email' and p_dir = 'asc' then g.email end) asc,
    (case when p_sort = 'email' and p_dir <> 'asc' then g.email end) desc,
    (case when p_sort = 'last_sign_in_at' and p_dir = 'asc' then g.last_sign_in_at end) asc nulls last,
    (case when p_sort = 'last_sign_in_at' and p_dir <> 'asc' then g.last_sign_in_at end) desc nulls last,
    (case when coalesce(p_sort, 'created_at') = 'created_at' and p_dir = 'asc' then g.created_at end) asc,
    g.created_at desc
  limit greatest(p_limit, 1) offset greatest(p_offset, 0)
$$;
revoke all on function staff_list_users(text, text, text, text[], text, text, int, int) from public, anon, authenticated;
grant execute on function staff_list_users(text, text, text, text[], text, text, int, int) to service_role;

create or replace function staff_user_counts(p_admins text[]) returns json
language sql stable security definer set search_path = public, auth as $$
  with base as (
    select u.id,
           (lower(u.email) = any (select lower(a) from unnest(coalesce(p_admins, '{}')) a)) as is_admin,
           coalesce(array_agg(o.plan::text) filter (where o.id is not null), '{}') as plans
    from auth.users u left join org_members m on m.user_id = u.id left join orgs o on o.id = m.org_id group by u.id
  )
  select json_build_object(
    'all', count(*),
    'admins', count(*) filter (where is_admin),
    'paying', count(*) filter (where exists (select 1 from unnest(plans) x where x <> 'trial')),
    'free', count(*) filter (where not is_admin and not exists (select 1 from unnest(plans) x where x <> 'trial')),
    'starter', count(*) filter (where 'starter' = any (plans)),
    'pro', count(*) filter (where 'pro' = any (plans)),
    'advanced', count(*) filter (where 'advanced' = any (plans))
  ) from base
$$;
revoke all on function staff_user_counts(text[]) from public, anon, authenticated;
grant execute on function staff_user_counts(text[]) to service_role;
