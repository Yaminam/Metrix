-- Brand Index: which brand on the niche's list is the customer's own. Idempotent.
--
-- The customer page used to find "You" by matching the brand's name and other names against the brand list,
-- and customers can edit those: adding "Zoho CRM" as another name showed Zoho's row as theirs. Now the row is
-- picked once, when the brand is linked to a niche (by domain, then name; see src/lib/brand-index/link.ts),
-- stored here, and reviewable by staff on the niche's Customers tab. Like index_niche_id (0092), a browser
-- session can't set it on insert or change it on update; the service role can.

alter table projects add column if not exists index_brand_id uuid references index_brands(id) on delete set null;

create or replace function guard_project_index_niche() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.index_niche_id := null;
    new.index_brand_id := null;
    return new;
  end if;
  if new.index_niche_id is distinct from old.index_niche_id or new.index_brand_id is distinct from old.index_brand_id then
    raise exception 'The Brand Index industry is set by haylow.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists projects_guard_index_niche on projects;
create trigger projects_guard_index_niche before insert or update on projects
  for each row execute function guard_project_index_niche();
