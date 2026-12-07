"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { addNiche } from "./actions";

const inputCls = "h-9 w-full rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";

export function AddNiche({ cost, base }: { cost: number; base: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError(null);
    start(async () => {
      const res = await addNiche({ sector: String(f.get("sector")), industry: String(f.get("industry")), name: String(f.get("niche")), market: String(f.get("market")) });
      if (!res.ok) return setError(res.error);
      router.push(`${base}/${res.id}?tab=questions`);
    });
  }

  return (
    <div className="space-y-3">
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
          <Plus className="h-3.5 w-3.5" />
          Add niche
        </button>
      )}
      {open && (
        <form onSubmit={submit} className="grid gap-3 rounded-xl border border-line bg-canvas/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1 text-[12.5px] text-text-muted">
            Sector
            <input id="niche-sector" name="sector" required maxLength={60} placeholder="Technology" className={inputCls} />
          </label>
          <label className="grid gap-1 text-[12.5px] text-text-muted">
            Industry
            <input id="niche-industry" name="industry" required maxLength={60} placeholder="Social & messaging" className={inputCls} />
          </label>
          <label className="grid gap-1 text-[12.5px] text-text-muted">
            Niche
            <input id="niche-name" name="niche" required minLength={2} maxLength={80} placeholder="Social media platforms" className={inputCls} />
          </label>
          <label className="grid gap-1 text-[12.5px] text-text-muted">
            Market
            <select id="niche-market" name="market" defaultValue="IN" className={inputCls}>
              <option value="IN">India</option>
              <option value="Global">Global</option>
              <option value="US">United States</option>
              <option value="GB">United Kingdom</option>
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" disabled={pending} className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90 disabled:opacity-40">
              {pending ? "Adding…" : "Add and write questions"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md px-2 py-1 text-[12.5px] font-medium text-text-muted hover:text-text">
              Cancel
            </button>
            <span className="text-[12px] text-text-faint">About ${cost.toFixed(2)} a month once it runs.</span>
            {error && <span className="text-[12.5px] text-red">{error}</span>}
          </div>
        </form>
      )}
    </div>
  );
}
