-- Entity-clarity / brand-confusion diagnosis (item 8 from the LLMPulse
-- benchmark). Generalizes the Toshiba/Carrier JV example: any brand can have
-- a related legal entity (parent, subsidiary, JV partner, licensor,
-- distributor, former name) that an AI response might conflate it with,
-- crediting the wrong entity for the brand's real capabilities. Deliberately
-- a separate table from `competitors` — a JV partner or parent company is
-- not a market rival, and mixing them would corrupt share-of-voice.

create table brand_related_entities (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  relationship text not null
    check (relationship in ('parent', 'subsidiary', 'jv_partner', 'licensor', 'licensee', 'former_name', 'distributor', 'other')),
  notes text,
  created_at timestamptz not null default now()
);

create index brand_related_entities_project_id_idx on brand_related_entities(project_id);

alter table brand_related_entities enable row level security;

create policy "brand_related_entities_select_members" on brand_related_entities
  for select using (is_org_member(org_id_for_project(project_id)));

create policy "brand_related_entities_insert_members" on brand_related_entities
  for insert with check (is_org_member(org_id_for_project(project_id)));

create policy "brand_related_entities_delete_members" on brand_related_entities
  for delete using (is_org_member(org_id_for_project(project_id)));

-- Per-check confusion signals, same storage convention as competitor_mentions
-- — an array here rather than a map since entities are identified by name
-- alongside their relationship type, evidence text, and whether this
-- specific check's response showed conflation.
alter table check_results add column entity_confusion jsonb not null default '[]';
