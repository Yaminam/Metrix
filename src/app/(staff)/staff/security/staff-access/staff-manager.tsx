"use client";

import { useState, useTransition } from "react";
import { Check, Copy, UserPlus } from "lucide-react";
import { Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { changeStaffRole, inviteStaff, reissueSetupLink, removeStaff } from "./actions";

type Role = "super_admin" | "billing" | "content" | "support";
export type ManagedAccount = {
  id: string;
  login_id: string;
  role: Role;
  has_password: boolean;
  setup_expires_at: string | null;
  created_by: string;
  last_sign_in_at: string | null;
};

const ROLE_LABEL: Record<Role, string> = { super_admin: "Super admin", billing: "Billing", content: "Content", support: "Support" };
const ROLES = Object.keys(ROLE_LABEL) as Role[];
const inputCls = "h-9 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";
const primaryBtn = "h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-50";
const quietBtn = "rounded-md px-2 py-1 text-[12.5px] font-medium text-text-muted hover:bg-canvas hover:text-text disabled:opacity-50";

function when(iso: string | null) {
  return iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Never";
}

function LinkBox({ loginId, setupPath, expiresAt, onDone }: { loginId: string; setupPath: string; expiresAt: string; onDone: () => void }) {
  const link = `${window.location.origin}${setupPath}`;
  const [copied, setCopied] = useState(false);

  function copy(e: React.MouseEvent<HTMLButtonElement>) {
    const field = e.currentTarget.parentElement?.querySelector("input");
    navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => field?.select(),
    );
  }

  return (
    <div className="rounded-lg border border-line bg-canvas/60 p-4">
      <p className="text-[13px] font-medium text-text">Setup link for {loginId}</p>
      <p className="mt-1 text-[12.5px] text-text-muted">
        Send this to them privately. It works once, expires {when(expiresAt)}, and won&apos;t be shown again.
      </p>
      <div className="mt-3 flex gap-2">
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Setup link" className={`${inputCls} min-w-0 flex-1 font-mono text-[12px]`} />
        <button type="button" onClick={copy} className={`${primaryBtn} inline-flex items-center gap-1.5`}>
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <button type="button" onClick={onDone} className={`${quietBtn} mt-2`}>
        Done
      </button>
    </div>
  );
}

function status(a: ManagedAccount, now: number) {
  if (a.has_password) return <StatusPill tone="green">Active</StatusPill>;
  if (a.setup_expires_at && new Date(a.setup_expires_at).getTime() > now) return <StatusPill tone="amber">Invite pending</StatusPill>;
  return <StatusPill tone="gray">Link expired</StatusPill>;
}

export function StaffManager({ accounts, me, now }: { accounts: ManagedAccount[]; me: string; now: number }) {
  const [pending, startTransition] = useTransition();
  const [adding, setAdding] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [role, setRole] = useState<Role>("support");
  const [link, setLink] = useState<{ loginId: string; setupPath: string; expiresAt: string } | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; kind: "remove" | "reset" } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const self = me.trim().toLowerCase();

  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg(res.ok ? { ok: true, text: done } : { ok: false, text: res.error });
    });
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const res = await inviteStaff(loginId, role);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setLink({ loginId: loginId.trim().toLowerCase(), setupPath: res.setupPath, expiresAt: res.expiresAt });
      setLoginId("");
      setAdding(false);
    });
  }

  function newLink(a: ManagedAccount) {
    setMsg(null);
    startTransition(async () => {
      const res = await reissueSetupLink(a.id);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setLink({ loginId: a.login_id, setupPath: res.setupPath, expiresAt: res.expiresAt });
    });
  }

  return (
    <Panel
      flush
      title="Team"
      subtitle="Everyone who can sign in to the control panel. Changes apply straight away."
      action={
        !adding && (
          <button type="button" onClick={() => setAdding(true)} className={`${primaryBtn} inline-flex items-center gap-1.5`}>
            <UserPlus className="h-3.5 w-3.5" />
            Add staff member
          </button>
        )
      }
    >
      {(adding || link || msg) && (
        <div className="space-y-3 border-b border-line px-5 py-4">
          {adding && (
            <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
              <label className="grid gap-1 text-[12.5px] text-text-muted">
                Sign-in ID
                <input
                  id="staff-login-id"
                  required
                  autoFocus
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="name@company.com or a short ID"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={inputCls}
                />
              </label>
              <label className="grid gap-1 text-[12.5px] text-text-muted">
                Role
                <select id="staff-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={inputCls}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={pending} className={primaryBtn}>
                {pending ? "Adding..." : "Add and get link"}
              </button>
              <button type="button" onClick={() => setAdding(false)} className={quietBtn}>
                Cancel
              </button>
            </form>
          )}
          {link && <LinkBox {...link} onDone={() => setLink(null)} />}
          {msg && <p className={`text-[12.5px] ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</p>}
        </div>
      )}

      <TableWrap>
        <table className={`${tableClass} min-w-[760px]`}>
          <thead className={theadClass}>
            <tr>
              <th className={thClass}>ID</th>
              <th className={thClass}>Role</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Last sign-in</th>
              <th className={thClass}>Added by</th>
              <th className={`${thClass} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody className={tbodyClass}>
            {accounts.map((a) => {
              const isMe = a.login_id === self;
              return (
                <tr key={a.id} className={trClass}>
                  <td className={tdClass}>
                    <span className="font-medium">{a.login_id}</span>
                    {isMe && <span className="ml-2 text-[11.5px] text-chart-positive">You</span>}
                  </td>
                  <td className={tdClass}>
                    {isMe ? (
                      ROLE_LABEL[a.role]
                    ) : (
                      <select
                        aria-label={`Role for ${a.login_id}`}
                        value={a.role}
                        disabled={pending}
                        onChange={(e) => run(() => changeStaffRole(a.id, e.target.value), `${a.login_id} is now ${ROLE_LABEL[e.target.value as Role]}.`)}
                        className={`${inputCls} h-8`}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className={tdClass}>{status(a, now)}</td>
                  <td className={tdMutedClass}>{when(a.last_sign_in_at)}</td>
                  <td className={tdMutedClass}>{a.created_by}</td>
                  <td className={`${tdClass} text-right whitespace-nowrap`}>
                    {isMe ? (
                      <span className="text-[12.5px] text-text-faint">Another super admin can change this</span>
                    ) : confirming?.id === a.id ? (
                      <span className="inline-flex items-center gap-1">
                        <span className="text-[12.5px] text-text-muted">
                          {confirming.kind === "remove" ? `Remove ${a.login_id}?` : "Signs them out until they set a new password."}
                        </span>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => {
                            setConfirming(null);
                            if (confirming.kind === "remove") run(() => removeStaff(a.id), `${a.login_id} was removed and signed out.`);
                            else newLink(a);
                          }}
                          className={`${quietBtn} text-red hover:text-red`}
                        >
                          {confirming.kind === "remove" ? "Remove" : "Reset"}
                        </button>
                        <button type="button" onClick={() => setConfirming(null)} className={quietBtn}>
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => (a.has_password ? setConfirming({ id: a.id, kind: "reset" }) : newLink(a))}
                          className={quietBtn}
                        >
                          {a.has_password ? "Reset password" : "New setup link"}
                        </button>
                        <button type="button" disabled={pending} onClick={() => setConfirming({ id: a.id, kind: "remove" })} className={quietBtn}>
                          Remove
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableWrap>
    </Panel>
  );
}
