"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { createApiKey, revokeApiKey } from "@/app/(workspace)/orgs/[orgId]/settings/api-key-actions";

export type ApiKeyRow = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };

/** Read-only API keys for the workspace. The full key is shown once, right after it is created. */
export function ApiKeysCard({ orgId, keys, canManage, paid, apiBase }: { orgId: string; keys: ApiKeyRow[]; canManage: boolean; paid: boolean; apiBase: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const active = keys.filter((k) => !k.revokedAt);

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-muted">
        Read your brands&apos; visibility, share of voice, prompts, runs and actions from your own tools (Looker Studio, a spreadsheet, a
        dashboard). Keys are read-only. {!paid && "Available on paid plans."}
      </p>

      {created && (
        <div className="rounded-xl border border-chart-positive/30 bg-chart-positive/5 p-3 text-sm">
          <p className="font-medium text-text">Copy your new key now. It won&apos;t be shown again.</p>
          <div className="mt-2 flex gap-2">
            <input readOnly value={created} onFocus={(e) => e.currentTarget.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 font-mono text-xs text-text" />
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(created).then(() => setCopied(true))}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 text-sm text-text"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-2 font-mono text-[11.5px] text-text-muted">curl -H &quot;Authorization: Bearer {created.slice(0, 12)}…&quot; {apiBase}/brands</p>
        </div>
      )}

      {canManage && paid && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startTransition(async () => {
              const res = await createApiKey(orgId, name);
              if (!res.ok) return setError(res.error);
              setCreated(res.key);
              setCopied(false);
              setName("");
              router.refresh();
            });
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Key name, e.g. Looker Studio"
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-canvas/60 px-3 text-sm text-text focus:border-text-faint focus:bg-paper focus:outline-none"
          />
          <button type="submit" disabled={pending || !name.trim()} className="inline-flex h-9 items-center gap-2 rounded-lg bg-text px-4 text-sm font-medium text-paper disabled:opacity-50">
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Create key
          </button>
        </form>
      )}
      {error && <p className="text-sm text-red">{error}</p>}

      {active.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {active.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="font-medium text-text">{k.name}</span> <span className="font-mono text-xs text-text-muted">{k.prefix}…</span>
              </span>
              <span className="flex items-center gap-3 text-xs text-text-muted" suppressHydrationWarning>
                {k.lastUsedAt ? `Last used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "Never used"}
                {canManage && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await revokeApiKey(orgId, k.id);
                        if (!res.ok) setError(res.error);
                        router.refresh();
                      })
                    }
                    className="font-medium text-text-muted underline underline-offset-4 hover:text-red"
                  >
                    Revoke
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
