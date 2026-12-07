-- Platform staff admin panel: org suspension + an audit trail of admin
-- actions. Staff membership itself is NOT stored in the database — it's a
-- server-only env allowlist (STAFF_EMAILS, checked in src/lib/staff.ts) so
-- promoting/demoting staff never needs a migration or touches
-- customer-facing RLS.

alter table orgs
  add column suspended_at timestamptz,
  add column suspended_reason text;

create table admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  org_id uuid references orgs(id) on delete set null,
  action text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_log_org_id_idx on admin_audit_log(org_id);
create index admin_audit_log_created_at_idx on admin_audit_log(created_at desc);

alter table admin_audit_log enable row level security;
-- Deliberately no policies: only the service-role client (staff server
-- actions, which gate on STAFF_EMAILS first) can read or write this table.
-- Org owners and members — even org "admin" role — must never see
-- platform-wide admin activity.
