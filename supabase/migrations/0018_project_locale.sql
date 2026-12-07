-- Brands had a country/language on record but nothing actually used them
-- when running checks against the AI engines, so every check answered as a
-- US/global-default query regardless of where the brand actually operates.
-- Adds timezone (country/language already existed) and backfills it from
-- each project's existing country, so every project has a real value before
-- the column is made required. Also snapshots the country a check actually
-- ran under onto `checks`, so past runs can be audited for which market they
-- were localized to.

alter table projects add column timezone text;

update projects set timezone = case country
  when 'US' then 'America/New_York'
  when 'GB' then 'Europe/London'
  when 'CA' then 'America/Toronto'
  when 'AU' then 'Australia/Sydney'
  when 'IN' then 'Asia/Kolkata'
  when 'DE' then 'Europe/Berlin'
  when 'FR' then 'Europe/Paris'
  when 'ES' then 'Europe/Madrid'
  when 'IT' then 'Europe/Rome'
  when 'NL' then 'Europe/Amsterdam'
  when 'BR' then 'America/Sao_Paulo'
  when 'MX' then 'America/Mexico_City'
  when 'SG' then 'Asia/Singapore'
  when 'AE' then 'Asia/Dubai'
  when 'ZA' then 'Africa/Johannesburg'
  when 'JP' then 'Asia/Tokyo'
  else 'UTC'
end
where timezone is null;

alter table projects alter column timezone set default 'UTC';
alter table projects alter column timezone set not null;

alter table checks add column locale_country text;
