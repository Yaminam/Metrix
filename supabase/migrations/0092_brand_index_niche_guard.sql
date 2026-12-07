-- Brand Index: only staff and the server choose which niche a brand is ranked in. Idempotent.
--
-- Members may update their projects (0065), and projects.index_niche_id (0090) was writable with them: a
-- customer could point their brand at any niche, including one staff haven't published, whose name and sector
-- the "being added" page would then show. Now a browser session can't set it on insert (it is cleared) or
-- change it on update (refused). The service role (staff panel, onboarding's server action) is unaffected.
-- Same service-role convention as 0085: current_user is 'authenticated' or 'anon' only for a browser session.

create or replace function guard_project_index_niche() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.index_niche_id := null;
    return new;
  end if;
  if new.index_niche_id is distinct from old.index_niche_id then
    raise exception 'The Brand Index industry is set by haylow.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists projects_guard_index_niche on projects;
create trigger projects_guard_index_niche before insert or update on projects
  for each row execute function guard_project_index_niche();
