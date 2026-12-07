-- Deleting a workspace was previously impossible for everyone, including its
-- owner — no delete policy existed on `orgs`. Deleting an org cascades to
-- every brand, prompt, competitor, check, and check_result under it via the
-- on-delete-cascade foreign keys already in 0001, so this single policy is
-- enough to make workspace deletion work end to end.

create policy "orgs_delete_admins" on orgs
  for delete using (is_org_admin(id));
