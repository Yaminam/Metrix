"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { saveBranding } from "@/app/(workspace)/orgs/[orgId]/settings/branding-actions";
import type { ReportBranding } from "@/lib/reports/branding";

const field =
  "h-10 w-full rounded-lg border border-line bg-canvas/60 px-3 text-sm text-text hover:border-text-faint/60 focus:border-text-faint focus:bg-paper focus:outline-none disabled:opacity-60";

/** White-label for the workspace's reports and share links. */
export function BrandingCard({ orgId, initial, canManage, paid }: { orgId: string; initial: ReportBranding; canManage: boolean; paid: boolean }) {
  const [name, setName] = useState(initial.displayName ?? "");
  const [logo, setLogo] = useState(initial.logoUrl ?? "");
  const [color, setColor] = useState(initial.accentColor ?? "");
  const [hide, setHide] = useState(initial.hidePlatformBranding);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const disabled = !canManage || !paid || pending;

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-muted">
        Put your agency&apos;s name, logo and colour on reports, monthly snapshots and client share links.
        {!paid && " Available on paid plans."}
        {paid && !canManage && " Only owners and admins can change this."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-text">Agency name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Northwind Digital" disabled={disabled} className={`${field} mt-1.5`} />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-text">Accent colour</span>
          <span className="mt-1.5 flex gap-2">
            <input type="color" value={color || "#1f6feb"} onChange={(e) => setColor(e.target.value)} disabled={disabled} className="h-10 w-12 rounded-lg border border-line bg-paper" aria-label="Pick colour" />
            <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="#1f6feb (optional)" disabled={disabled} className={field} />
          </span>
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-text">Logo link</span>
        <input value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="https://youragency.com/logo.png" disabled={disabled} className={`${field} mt-1.5`} />
        <span className="mt-1 block text-xs text-text-muted">A public https:// link to a PNG, SVG or JPG. Shown at the top of every report.</span>
      </label>
      {logo.startsWith("https://") && (
        // eslint-disable-next-line @next/next/no-img-element -- preview of the agency's own logo
        <img src={logo} alt="" referrerPolicy="no-referrer" className="h-8 w-auto max-w-[200px] rounded border border-line bg-paper object-contain p-1" />
      )}
      <label className="flex items-start gap-2 text-sm text-text">
        <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} disabled={disabled} className="mt-0.5" />
        <span>
          Hide &quot;Metrix&quot; on reports
          <span className="block text-xs text-text-muted">Reports then show only your agency name.</span>
        </span>
      </label>
      <div className="flex items-center justify-end gap-3">
        {msg && <span className={`text-sm ${msg.ok ? "text-chart-positive" : "text-red"}`}>{msg.text}</span>}
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            startTransition(async () => {
              const res = await saveBranding(orgId, { displayName: name, logoUrl: logo, accentColor: color, hidePlatformBranding: hide });
              setMsg(res.ok ? { ok: true, text: "Saved." } : { ok: false, text: res.error });
            })
          }
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-text px-4 text-sm font-medium text-paper disabled:opacity-50"
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          Save branding
        </button>
      </div>
    </div>
  );
}
