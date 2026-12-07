-- Engine selection ("any 3 of 5") made explicit in the data, and enforced by
-- the database on every write path, not just the server actions.
--
--   plan_limits.max_engines_per_project  how many engines a brand may enable
--   plan_limits.allowed_engines          which ones (NULL = any of the five)
--
-- Trial is "Gemini or ChatGPT" (one engine); Starter/Pro pick any 3; Advanced
-- all 5. project_engines rows are the selection itself.
alter table plan_limits add column allowed_engines text[];
update plan_limits set allowed_engines = array['gemini', 'chatgpt'] where plan = 'trial';

-- The upgraded model tier costs more per check. Only plans whose default tier
-- is "upgraded" (pro, advanced) may pick it, mirroring tierForPlan() in the app.
create or replace function enforce_engine_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_plan text; v_max int; v_allowed text[]; v_count int;
begin
  select org_id into v_org from projects where id = new.project_id;
  if v_org is null then return new; end if;
  select o.plan into v_plan from orgs o where o.id = v_org;
  select pl.max_engines_per_project, pl.allowed_engines into v_max, v_allowed from plan_limits pl where pl.plan = v_plan;

  if tg_op = 'INSERT' or new.engine_id is distinct from old.engine_id then
    if v_allowed is not null and not (new.engine_id = any (v_allowed)) then
      raise exception 'plan_limit_engines: your plan only includes % — upgrade to unlock the other engines', array_to_string(v_allowed, ' and ') using errcode = 'P0001';
    end if;
  end if;

  if tg_op = 'INSERT' then
    -- BEFORE INSERT fires even for ON CONFLICT re-inserts; an engine already enabled isn't "adding one".
    if exists (select 1 from project_engines where project_id = new.project_id and engine_id = new.engine_id) then
      return new;
    end if;
    if v_max is not null then
      select count(*) into v_count from project_engines where project_id = new.project_id;
      if v_count >= v_max then
        raise exception 'plan_limit_engines: your plan allows up to % engines per brand', v_max using errcode = 'P0001';
      end if;
    end if;
  end if;

  if new.model_tier = 'upgraded' and (tg_op = 'INSERT' or old.model_tier is distinct from 'upgraded') and v_plan not in ('pro', 'advanced') then
    raise exception 'plan_limit_model: the upgraded model is available on Pro and Advanced' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists project_engines_plan_limit on project_engines;
drop function if exists enforce_engine_limit();
create trigger project_engines_rules before insert or update on project_engines for each row execute function enforce_engine_rules();
