-- Server-side search for the audit log, waitlist and support inbox.
create extension if not exists pg_trgm;

create index if not exists admin_audit_created_idx on admin_audit_log (created_at desc);
create index if not exists admin_audit_action_idx on admin_audit_log (action, created_at desc);
create index if not exists admin_audit_org_idx on admin_audit_log (org_id, created_at desc);
create index if not exists admin_audit_actor_trgm on admin_audit_log using gin (actor_email gin_trgm_ops);
create index if not exists waitlist_email_trgm on waitlist_signups using gin (email gin_trgm_ops);
create index if not exists contact_email_trgm on contact_submissions using gin (email gin_trgm_ops);
create index if not exists contact_name_trgm on contact_submissions using gin (name gin_trgm_ops);

create or replace function staff_search_audit(
  p_q text, p_actions text[], p_actor text, p_org uuid, p_from timestamptz, p_to timestamptz, p_limit int, p_offset int
) returns table (id uuid, actor_email text, action text, org_id uuid, org_name text, detail jsonb, created_at timestamptz, total bigint)
language sql stable security definer set search_path = public as $$
  with f as (
    select a.id, a.actor_email::text, a.action::text, a.org_id, o.name as org_name, a.detail::jsonb as detail, a.created_at
    from admin_audit_log a left join orgs o on o.id = a.org_id
    where (p_actions is null or a.action = any (p_actions))
      and (coalesce(p_actor, '') = '' or a.actor_email ilike '%' || p_actor || '%')
      and (p_org is null or a.org_id = p_org)
      and (p_from is null or a.created_at >= p_from)
      and (p_to is null or a.created_at <= p_to)
      and (coalesce(p_q, '') = '' or a.actor_email ilike '%' || p_q || '%' or a.action ilike '%' || replace(p_q, ' ', '_') || '%'
           or o.name ilike '%' || p_q || '%' or a.detail::text ilike '%' || p_q || '%')
  )
  select f.*, (select count(*) from f) from f order by f.created_at desc limit greatest(p_limit, 1) offset greatest(p_offset, 0)
$$;
revoke all on function staff_search_audit(text, text[], text, uuid, timestamptz, timestamptz, int, int) from public, anon, authenticated;
grant execute on function staff_search_audit(text, text[], text, uuid, timestamptz, timestamptz, int, int) to service_role;

create or replace function staff_audit_stats() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'total', (select count(*) from admin_audit_log),
    'last24h', (select count(*) from admin_audit_log where created_at >= now() - interval '24 hours'),
    'last7d', (select count(*) from admin_audit_log where created_at >= now() - interval '7 days'),
    'admins7d', (select count(distinct actor_email) from admin_audit_log where created_at >= now() - interval '7 days'),
    'actions', coalesce((select json_agg(a order by a) from (select distinct action as a from admin_audit_log) x), '[]'::json),
    'topActors', coalesce((select json_agg(t) from (select actor_email as name, count(*) as n from admin_audit_log where created_at >= now() - interval '30 days' group by 1 order by 2 desc limit 5) t), '[]'::json)
  )
$$;
revoke all on function staff_audit_stats() from public, anon, authenticated;
grant execute on function staff_audit_stats() to service_role;

create or replace function staff_search_waitlist(
  p_q text, p_country text, p_from timestamptz, p_to timestamptz, p_limit int, p_offset int
) returns table (id uuid, email text, country text, created_at timestamptz, total bigint)
language sql stable security definer set search_path = public as $$
  with f as (
    select w.id, w.email::text, w.country::text, w.created_at from waitlist_signups w
    where (coalesce(p_q, '') = '' or w.email ilike '%' || p_q || '%')
      and (coalesce(p_country, '') = '' or (p_country = 'Unknown' and w.country is null) or w.country = p_country)
      and (p_from is null or w.created_at >= p_from) and (p_to is null or w.created_at <= p_to)
  )
  select f.*, (select count(*) from f) from f order by f.created_at desc limit greatest(p_limit, 1) offset greatest(p_offset, 0)
$$;
revoke all on function staff_search_waitlist(text, text, timestamptz, timestamptz, int, int) from public, anon, authenticated;
grant execute on function staff_search_waitlist(text, text, timestamptz, timestamptz, int, int) to service_role;

create or replace function staff_waitlist_stats() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'total', (select count(*) from waitlist_signups),
    'last7d', (select count(*) from waitlist_signups where created_at >= now() - interval '7 days'),
    'today', (select count(*) from waitlist_signups where created_at >= date_trunc('day', now())),
    'countries', coalesce((select json_agg(c) from (select coalesce(country, 'Unknown') as name, count(*) as n from waitlist_signups group by 1 order by 2 desc limit 12) c), '[]'::json),
    'daily', coalesce((select json_agg(d order by d.day) from (
        select to_char(g::date, 'YYYY-MM-DD') as day, (select count(*) from waitlist_signups w where w.created_at::date = g::date) as n
        from generate_series(current_date - 29, current_date, interval '1 day') g) d), '[]'::json)
  )
$$;
revoke all on function staff_waitlist_stats() from public, anon, authenticated;
grant execute on function staff_waitlist_stats() to service_role;

create or replace function staff_search_contacts(p_q text, p_status text, p_limit int, p_offset int)
returns table (id uuid, name text, email text, company text, message text, status text, created_at timestamptz, total bigint)
language sql stable security definer set search_path = public as $$
  with f as (
    select c.id, c.name::text, c.email::text, c.company::text, c.message::text, c.status::text, c.created_at from contact_submissions c
    where (coalesce(p_status, '') = '' or c.status = p_status)
      and (coalesce(p_q, '') = '' or c.name ilike '%' || p_q || '%' or c.email ilike '%' || p_q || '%' or c.company ilike '%' || p_q || '%' or c.message ilike '%' || p_q || '%')
  )
  select f.*, (select count(*) from f) from f
  order by (case when f.status = 'new' then 0 else 1 end), f.created_at desc limit greatest(p_limit, 1) offset greatest(p_offset, 0)
$$;
revoke all on function staff_search_contacts(text, text, int, int) from public, anon, authenticated;
grant execute on function staff_search_contacts(text, text, int, int) to service_role;
