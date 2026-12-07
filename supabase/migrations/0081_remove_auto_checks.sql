-- Auto checks (0077) are removed from the product: customers start every run themselves.
-- Drops the schedules, their guard trigger and the link from runs. Past runs are kept (their
-- kind 'custom' stays allowed by runs_kind_check so history still loads).
-- Remove any server crontab entry that calls /api/cron/auto-checks: that route no longer exists.

alter table runs drop column if exists schedule_id;
drop table if exists auto_checks cascade;
drop function if exists auto_checks_guard();
