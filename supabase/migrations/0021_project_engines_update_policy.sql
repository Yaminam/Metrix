-- project_engines only had select/insert/delete policies; picking a model
-- tier for an already-enabled engine needs update too.
create policy "project_engines_update_members" on project_engines
  for update using (is_org_member(org_id_for_project(project_id)));
