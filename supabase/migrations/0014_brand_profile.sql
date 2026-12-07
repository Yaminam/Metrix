-- Brand profile fields collected by the new-brand onboarding wizard —
-- category/description feed prompt generation, language pairs with the
-- existing country column, brand_aliases are alternate names/abbreviations
-- an AI engine might use when mentioning the brand (distinct from
-- project_domain_aliases, which is alternate *domains* for citation
-- ownership matching).

alter table projects add column category text;
alter table projects add column description text;
alter table projects add column language text not null default 'en';
alter table projects add column brand_aliases text[] not null default '{}';

alter table projects add constraint projects_brand_aliases_max5
  check (array_length(brand_aliases, 1) is null or array_length(brand_aliases, 1) <= 5);
