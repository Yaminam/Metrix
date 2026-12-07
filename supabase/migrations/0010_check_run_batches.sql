-- Groups checks fired by the same "Run check now" click (or cron invocation)
-- into one run, so a run-history view can show "what ran on this run" rather
-- than a flat, ungroupable list of individual checks. Nullable — checks
-- written before this migration simply won't be grouped with anything.

alter table checks add column run_batch_id uuid;

create index checks_run_batch_id_idx on checks(run_batch_id);
