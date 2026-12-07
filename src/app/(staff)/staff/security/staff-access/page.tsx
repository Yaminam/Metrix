import { Check, ShieldCheck, Users } from "lucide-react";
import { Avatar, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { requireStaffPage, roleHas } from "@/server/staff/staff";
import { listStaffAccounts, SETUP_LINK_TTL_HOURS } from "@/server/staff/staff-accounts";
import { StaffManager } from "./staff-manager";

export const metadata = {
  title: "Staff Access - Staff",
  robots: { index: false, follow: false },
};

const MATRIX: { role: string; label: string; can: string; tone: "purple" | "green" | "blue" | "gray" }[] = [
  { role: "super_admin", label: "Super admin", can: "Everything: organisations, billing, content, support, report links", tone: "purple" },
  { role: "billing", label: "Billing", can: "Suspend/unsuspend, plan overrides, subscriptions, payments, new customers, reminders", tone: "green" },
  { role: "content", label: "Content", can: "Blog posts and site copy", tone: "blue" },
  { role: "support", label: "Support", can: "Support inbox and revoking report share links", tone: "gray" },
];

const code = "rounded bg-canvas px-1.5 py-0.5 text-[12.5px]";

// Server render, once per request: decides whether a pending setup link has expired.
function requestTime() {
  return Date.now();
}

export default async function StaffAccessPage() {
  // First line, like every staff page: the layout alone does not gate a partial render.
  const me = await requireStaffPage();
  // Only super admins see who has access; everyone else gets roles and counts, so the page
  // can't become a way to enumerate admins.
  const canManage = roleHas(me.staffRole, "staff.write");
  const accounts = await listStaffAccounts();
  const counts: Record<string, number> = {};
  for (const a of accounts) if (a.has_password) counts[a.role] = (counts[a.role] ?? 0) + 1;
  const total = MATRIX.reduce((a, m) => a + (counts[m.role] ?? 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Staff Access" description={canManage ? "Add, re-role and remove control-panel accounts." : "How platform-staff access is controlled today."} />

      <div className="grid gap-4 sm:grid-cols-2">
        <KpiCard label="Staff members" value={total} icon={Users} hint="who can sign in, across all roles" />
        <KpiCard label="Your role" value={<span className="text-[22px] capitalize">{me?.staffRole.replace("_", " ") ?? "-"}</span>} icon={ShieldCheck} tone="good" hint={me?.email} />
      </div>

      <Panel
        flush
        title="Your access"
        action={me ? <StatusPill tone="green">Signed in</StatusPill> : undefined}
      >
        <div className="flex items-center gap-3 px-5 py-4">
          <Avatar name={me?.email ?? "?"} size={36} />
          <p className="text-[13.5px] text-text">
            Signed in as <span className="font-medium">{me?.email}</span> with the <span className="font-medium capitalize">{me?.staffRole.replace("_", " ")}</span> role.
          </p>
        </div>
      </Panel>

      {canManage && (
        <StaffManager
          accounts={accounts}
          me={me.email}
          now={requestTime()}
        />
      )}

      <Panel
        flush
        title="Roles and permissions"
        subtitle="Everyone on staff can read every page. Roles only limit what someone can change, and that is enforced on the server for every action. Hiding a button isn't the control."
      >
        <TableWrap>
          <table className={`${tableClass} min-w-[640px]`}>
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>Role</th>
                <th className={thClass}>Can change</th>
                <th className={`${thClass} text-right`}>People</th>
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {MATRIX.map((m) => (
                <tr key={m.role} className={trClass}>
                  <td className={tdClass}>
                    <span className="flex items-center gap-2">
                      <StatusPill tone={m.tone} dot={false}>{m.label}</StatusPill>
                      {me?.staffRole === m.role && (
                        <span className="inline-flex items-center gap-1 text-[11.5px] text-chart-positive">
                          <Check className="h-3 w-3" />
                          You
                        </span>
                      )}
                    </span>
                  </td>
                  <td className={tdMutedClass}>{m.can}</td>
                  <td className={`${tdClass} text-right font-semibold tabular-nums`}>{counts[m.role] ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>

      <Panel title="How it's configured">
        <p className="text-[13.5px] leading-relaxed text-text-muted">
          The control panel has its own sign-in, separate from the main app&apos;s login. Every account is stored in the server-only{" "}
          <code className={code}>staff_accounts</code> table and managed on this page, so adding, re-roling or removing someone takes effect straight away with no
          redeploy. Each new person gets a one-time link, valid for {SETUP_LINK_TTL_HOURS} hours, to choose their own password. Changing a role, resetting a
          password or removing an account ends that person&apos;s sessions on their next request, and every change is recorded in the audit log. No one can
          change their own account, and the last super admin who can sign in can&apos;t be removed. If no super admin can sign in at all, someone with server
          access runs <code className={code}>node scripts/create-staff-account.mjs &lt;id&gt;</code> to issue a new setup link. All of this is deliberately
          outside the customer org/RLS model, so no customer action can grant or raise staff access.
        </p>
      </Panel>
    </div>
  );
}
