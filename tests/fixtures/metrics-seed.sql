-- Reusable seed for the A5 metrics RPCs (0049_metrics.sql). Deterministic and re-runnable (it clears the seed project's checks first).
-- Load into a scratch copy of the local database:
--   psql -h /tmp -p 54329 -U postgres -d <copy> -v ON_ERROR_STOP=1 -f tests/fixtures/metrics-seed.sql
-- Project 22222222-...: brand "Acme" (acme.com), 6 prompts, 90 answers over the last 80 days
-- across 3 engines, 5 brands (1 own, 2 competitors, 2 discovered), sources on 8 domains.

delete from checks where prompt_id in (select id from prompts where project_id = '22222222-2222-2222-2222-222222222222');
insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111') on conflict do nothing;
insert into orgs (id, name, slug, plan) values ('33333333-3333-3333-3333-333333333333', 'Seed Org', 'seed-org', 'pro') on conflict do nothing;
insert into org_members (org_id, user_id, role) values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'owner') on conflict do nothing;
insert into projects (id, org_id, brand_name, domain) values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'Acme', 'acme.com') on conflict do nothing;
insert into project_domain_aliases (project_id, domain) select '22222222-2222-2222-2222-222222222222', 'acme.io' where not exists (select 1 from project_domain_aliases where domain = 'acme.io');
insert into engines (id, display_name, cost_per_check_usd) values ('chatgpt', 'ChatGPT', 0.01), ('gemini', 'Gemini', 0.01), ('perplexity', 'Perplexity', 0.01) on conflict do nothing;

insert into prompts (id, project_id, text)
select ('44444444-4444-4444-4444-44444444444' || g)::uuid, '22222222-2222-2222-2222-222222222222', 'Best tool for use case ' || g from generate_series(1, 6) g
on conflict do nothing;

insert into brands (id, project_id, name, domain, kind) values
  ('55555555-5555-5555-5555-555555555551', '22222222-2222-2222-2222-222222222222', 'Acme', 'acme.com', 'own'),
  ('55555555-5555-5555-5555-555555555552', '22222222-2222-2222-2222-222222222222', 'Rival', 'rival.com', 'competitor'),
  ('55555555-5555-5555-5555-555555555553', '22222222-2222-2222-2222-222222222222', 'Globex', 'globex.com', 'competitor'),
  ('55555555-5555-5555-5555-555555555554', '22222222-2222-2222-2222-222222222222', 'Initech', 'initech.com', 'discovered'),
  ('55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222', 'Umbrella', null, 'discovered')
on conflict do nothing;

-- 90 answers: i = 1..90, one per ~0.9 day, engine rotates, prompt rotates. i = 89 is a failed check.
insert into checks (id, prompt_id, engine_id, status, run_at, web_search, model, search_queries, raw_response)
select ('66666666-6666-6666-6666-' || lpad(i::text, 12, '0'))::uuid,
       ('44444444-4444-4444-4444-44444444444' || (1 + i % 6))::uuid,
       (array['chatgpt', 'gemini', 'perplexity'])[1 + i % 3],
       case when i = 89 then 'error' else 'success' end,
       now() - ((i * 0.88) || ' days')::interval,
       (i % 3) <> 1,
       'seed-model',
       case when (i % 3) <> 1 then jsonb_build_array('best tool ' || i, 'acme vs rival') else '[]'::jsonb end,
       jsonb_build_object('text', E'## Top picks\n\n1. **Acme** is a strong option.\n2. Rival is popular.\n\n- Globex is cheaper')
from generate_series(1, 90) i
on conflict do nothing;

insert into check_results (check_id, mentioned, position, sentiment, citations)
select ('66666666-6666-6666-6666-' || lpad(i::text, 12, '0'))::uuid, (i % 4) <> 0, case when (i % 4) <> 0 then 1 + i % 4 end, 'neutral', '[]'::jsonb
from generate_series(1, 90) i where i <> 89
on conflict do nothing;

-- Brand mentions. Own brand where the answer is mentioned; competitors and discovered by modulo.
insert into check_brands (check_id, brand_id, position, sentiment, mentions)
select ('66666666-6666-6666-6666-' || lpad(i::text, 12, '0'))::uuid, b.id, b.pos + (i % 2), b.sent[1 + i % 3], 1 + i % 3
from generate_series(1, 90) i
join (values
  ('55555555-5555-5555-5555-555555555551'::uuid, 1, array['positive', 'positive', 'neutral'], 3),
  ('55555555-5555-5555-5555-555555555552'::uuid, 2, array['neutral', 'positive', 'negative'], 2),
  ('55555555-5555-5555-5555-555555555553'::uuid, 3, array['neutral', 'neutral', 'negative'], 5),
  ('55555555-5555-5555-5555-555555555554'::uuid, 4, array['positive', 'neutral', 'neutral'], 7),
  ('55555555-5555-5555-5555-555555555555'::uuid, 5, array['negative', 'neutral', 'neutral'], 11)
) as b(id, pos, sent, modulus) on true
where i <> 89
  and case b.pos when 1 then (i % 4) <> 0 else (i % b.modulus) = 0 or (b.pos = 2 and i % 4 = 1) end
on conflict do nothing;

insert into domain_types (domain, type, source) values
  ('reddit.com', 'ugc', 'rule'), ('wikipedia.org', 'reference', 'rule'), ('g2.com', 'review', 'rule'),
  ('techcrunch.com', 'editorial', 'rule'), ('rival.com', 'corporate', 'rule'), ('nih.gov', 'institutional', 'rule')
on conflict do nothing;

-- Sources: 1..3 per answer from a rotating pool. Some rows have no domain_type so the domain_types cache is exercised.
insert into check_sources (check_id, url, domain, title, url_type, domain_type, position)
select ('66666666-6666-6666-6666-' || lpad(i::text, 12, '0'))::uuid,
       'https://' || d.dom || d.path, d.dom, 'Page on ' || d.dom, d.ut, d.dt, n
from generate_series(1, 90) i
cross join lateral generate_series(1, 1 + i % 3) n
cross join lateral (
  select * from (values
    (0, 'reddit.com', '/r/tools/comments/abc', 'discussion', null::text),
    (1, 'wikipedia.org', '/wiki/Tools', 'article', null),
    (2, 'g2.com', '/categories/tools', 'listicle', 'review'),
    (3, 'techcrunch.com', '/2026/01/tools', 'article', 'editorial'),
    (4, 'rival.com', '/pricing', 'product page', 'corporate'),
    (5, 'acme.com', '/features', 'product page', 'corporate'),
    (6, 'nih.gov', '/study/1', 'article', null),
    (7, 'www.reddit.com', '/r/saas/comments/xyz', 'discussion', 'ugc')
  ) v(k, dom, path, ut, dt) where v.k = (i + n) % 8
) d
where i <> 89
on conflict do nothing;
