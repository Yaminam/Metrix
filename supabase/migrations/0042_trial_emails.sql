-- Tracks which trial email an org last got, so the daily job sends each once.
alter table orgs add column if not exists trial_email_stage text
  check (trial_email_stage in ('ending', 'expired'));
-- Column-level grants keep customers from touching it (they may only update name).
