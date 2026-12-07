"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeMemberRole, inviteMember, removeMember, resendInvite, revokeInvite } from "@/app/(workspace)/orgs/[orgId]/settings/team-actions";
import { canChangeRole, canInvite, canRemoveMember, type OrgRole } from "@/lib/team/invites";
import type { TeamInvite, TeamMember } from "@/server/team/load";

const ROLE_LABEL: Record<OrgRole, string> = { owner: "Owner", admin: "Admin", member: "Member" };
const fieldClass = "h-10 min-w-0 rounded-xl border border-line bg-paper px-3 text-[13.5px] text-text outline-none focus:border-text-faint";
const btnClass = "inline-flex h-10 items-center justify-center rounded-xl border border-line bg-paper px-3.5 text-[13px] font-medium text-text transition-colors hover:bg-canvas disabled:opacity-50";

function daysLeft(iso: string) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - new Date().getTime()) / 86_400_000));
}

export function TeamCard({
  orgId,
  viewerId,
  viewerRole,
  paid,
  members,
  invites,
}: {
  orgId: string;
  viewerId: string;
  viewerRole: OrgRole;
  paid: boolean;
  members: TeamMember[];
  invites: TeamInvite[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const manage = canInvite(viewerRole);

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) {
    setMsg(null);
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: res.message ?? "Done." } : { ok: false, text: res.error ?? "Something went wrong." });
      if (res.ok) after?.();
    });
  }

  return (
    <div className="space-y-5">
      {manage && (
        <div>
          {paid ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(() => inviteMember(orgId, email, role), () => setEmail(""));
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@company.com"
                aria-label="Teammate email"
                className={`${fieldClass} flex-1 basis-56`}
              />
              <select value={role} onChange={(e) => setRole(e.target.value as "member" | "admin")} aria-label="Role" className={fieldClass}>
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button type="submit" disabled={pending || !email} className="inline-flex h-10 items-center rounded-xl bg-text px-4 text-[13px] font-medium text-paper disabled:opacity-50">
                {pending ? "Sending..." : "Send invitation"}
              </button>
            </form>
          ) : (
            <p className="rounded-xl border border-line bg-canvas p-3 text-[13px] text-text-muted">Inviting teammates is included on paid plans. Upgrade from the Billing page to add your team.</p>
          )}
          <p className="mt-2 text-[12px] text-text-faint">Admins can manage brands, members and billing. Members see the same brands and reports. Invitations expire after 7 days.</p>
        </div>
      )}

      {msg && <p className={`text-[13px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}

      <ul className="divide-y divide-line rounded-xl border border-line">
        {members.map((m) => {
          const self = m.userId === viewerId;
          const roleOptions = (["owner", "admin", "member"] as OrgRole[]).filter((r) => r === m.role || canChangeRole(viewerRole, m.role, r));
          return (
            <li key={m.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate text-[14px] text-text">
                  {m.email}
                  {self && <span className="ml-1.5 text-[12px] text-text-faint">(you)</span>}
                </p>
              </div>
              {roleOptions.length > 1 ? (
                <select
                  value={m.role}
                  disabled={pending}
                  aria-label={`Role for ${m.email}`}
                  onChange={(e) => run(() => changeMemberRole(orgId, m.userId, e.target.value))}
                  className={`${fieldClass} h-9`}
                >
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="rounded-full bg-canvas px-2.5 py-1 text-[12px] font-medium text-text-muted">{ROLE_LABEL[m.role]}</span>
              )}
              {canRemoveMember(viewerRole, m.role, self) && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    if (window.confirm(self ? "Leave this workspace?" : `Remove ${m.email} from this workspace?`)) run(() => removeMember(orgId, m.userId), self ? () => router.push("/dashboard") : undefined);
                  }}
                  className={`${btnClass} h-9 text-red`}
                >
                  {self ? "Leave" : "Remove"}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {manage && invites.length > 0 && (
        <div>
          <p className="mb-2 text-[12px] font-semibold tracking-[0.12em] text-text-faint uppercase">Pending invitations</p>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-[14px] text-text">{i.email}</p>
                  <p className="text-[12px] text-text-faint">
                    {ROLE_LABEL[i.role]} - expires in {daysLeft(i.expiresAt)} day{daysLeft(i.expiresAt) === 1 ? "" : "s"}
                  </p>
                </div>
                <button type="button" disabled={pending} onClick={() => run(() => resendInvite(orgId, i.id))} className={`${btnClass} h-9`}>
                  Resend
                </button>
                <button type="button" disabled={pending} onClick={() => run(() => revokeInvite(orgId, i.id))} className={`${btnClass} h-9`}>
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
