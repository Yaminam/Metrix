-- Successful checks whose answer was stored but never analysed (no
-- check_results row). Extraction can fail independently of the check itself,
-- and until now that failure was invisible: the dashboard just looked empty.
create or replace function staff_unanalysed_checks(p_days int) returns bigint
language sql security definer set search_path = public as $$
  select count(*) from checks c
  where c.status = 'success'
    and c.raw_response is not null
    and c.run_at >= now() - make_interval(days => p_days)
    and not exists (select 1 from check_results r where r.check_id = c.id)
$$;
revoke all on function staff_unanalysed_checks(int) from public, anon, authenticated;
grant execute on function staff_unanalysed_checks(int) to service_role;
