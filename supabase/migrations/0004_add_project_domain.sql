-- Brand domain — used for display and, later, to detect the brand's own
-- domain in the citation leaderboard.

alter table projects add column domain text;
