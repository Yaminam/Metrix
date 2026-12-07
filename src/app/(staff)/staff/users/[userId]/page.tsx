import { ADMIN_BASE } from "@/server/staff/admin-path";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createServiceClient } from "@/server/supabase/service";
import { Avatar, EmptyState, KpiCard, PageHeader, Panel, PlanPill, StatusPill } from "@/features/staff/components/ui";
import { Building2, Clock, Mail, ShieldCheck } from "lucide-react";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function StaffUserDetailPage(props: { params: Promise<{ userId: string }> }) {
  await requireStaffPage();
  const { userId } = await props.params;
  const supabase = createServiceClient();

  const { data: userResult, error } = await supabase.auth.admin.getUserById(userId);
  if (error || !userResult.user) notFound();
  const user = userResult.user;

  const { data: memberships } = await supabase.from("org_members").select("org_id, role, created_at").eq("user_id", userId);
  const orgIds = (memberships ?? []).map((m) => m.org_id);
  const { data: orgs } = orgIds.length
    ? await supabase.from("orgs").select("id, name, plan, suspended_at").in("id", orgIds)
    : { data: [] as { id: string; name: string; plan: string; suspended_at: string | null }[] };
  const orgById = new Map((orgs ?? []).map((o) => [o.id, o]));

  const { data: auditLog } = await supabase
    .from("admin_audit_log")
    .select("actor_email, action, org_id, created_at")
    .eq("actor_email", user.email ?? "")
    .order("created_at", { ascending: false })
    .limit(10);

  const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString() : "Never";

  return (
    <div className="space-y-6">
      <Link href={`${ADMIN_BASE}/users`} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted transition-colors hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        All users
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={user.email ?? user.id} size={56} />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={user.email ?? user.id}
            description={
              <>
                <span className="font-mono text-[12px]">{user.id}</span> · joined {new Date(user.created_at).toLocaleDateString()}
              </>
            }
            meta={user.email_confirmed_at ? <StatusPill tone="green">Confirmed</StatusPill> : <StatusPill tone="amber">Unconfirmed</StatusPill>}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Organisations" value={(memberships ?? []).length} icon={Building2} />
        <KpiCard label="Email confirmed" value={user.email_confirmed_at ? "Yes" : "No"} icon={Mail} tone={user.email_confirmed_at ? "good" : "warn"} />
        <KpiCard label="Provider" value={<span className="capitalize">{user.app_metadata?.provider ?? "email"}</span>} icon={ShieldCheck} />
        <KpiCard label="Last sign-in" value={<span className="text-[16px]">{lastSignIn}</span>} icon={Clock} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Organisations" subtitle="Memberships and roles">
          {(memberships ?? []).length === 0 ? (
            <EmptyState icon={Building2} title="Not a member of any org" />
          ) : (
            <ul className="divide-y divide-line">
              {(memberships ?? []).map((m) => {
                const org = orgById.get(m.org_id);
                return (
                  <li key={m.org_id} className="flex items-center justify-between gap-3 py-2.5 text-[13.5px] first:pt-0 last:pb-0">
                    <Link href={`${ADMIN_BASE}/organizations/${m.org_id}`} className="flex min-w-0 items-center gap-2.5 text-text hover:underline">
                      <Avatar name={org?.name ?? m.org_id} size={28} />
                      <span className="truncate">{org?.name ?? m.org_id}</span>
                    </Link>
                    <span className="flex shrink-0 items-center gap-2">
                      {org && <PlanPill plan={org.plan} />}
                      <span className="text-text-faint capitalize">{m.role}</span>
                      {org?.suspended_at && <StatusPill tone="red">Suspended</StatusPill>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Recent activity" subtitle="Admin actions by this user, if they are staff">
          {(auditLog ?? []).length === 0 ? (
            <EmptyState icon={Clock} title="No staff actions by this user" />
          ) : (
            <ul className="divide-y divide-line text-[12.5px] text-text-muted">
              {(auditLog ?? []).map((a, i) => (
                <li key={i} className="py-2 first:pt-0 last:pb-0">
                  <span className="font-medium text-text capitalize">{a.action.replace(/_/g, " ")}</span>
                  {a.org_id && orgById.get(a.org_id) ? ` · ${orgById.get(a.org_id)?.name}` : ""} · {new Date(a.created_at).toLocaleString()}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
