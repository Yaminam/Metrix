"use client";

import { useState, useTransition } from "react";
import { updateSiteContent, resetSiteContent } from "./actions";
import { Panel, StatusPill } from "@/features/staff/components/ui";

export function SiteCopyField({
  fieldKey,
  label,
  description,
  fallback,
  currentValue,
  isOverridden,
  multiline,
}: {
  fieldKey: string;
  label: string;
  description: string;
  fallback: string;
  currentValue: string;
  isOverridden: boolean;
  multiline?: boolean;
}) {
  const [value, setValue] = useState(currentValue);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await updateSiteContent(fieldKey, value);
      if (!res.ok) setError(res.error);
      else setSaved(true);
    });
  }

  function handleReset() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await resetSiteContent(fieldKey);
      if (!res.ok) setError(res.error);
      else setValue(fallback);
    });
  }

  const dirty = value !== currentValue;
  const fieldClass = "mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-text outline-none placeholder:text-text-faint focus:border-text-faint focus:ring-2 focus:ring-line";

  return (
    <Panel
      title={label}
      subtitle={description}
      action={<StatusPill tone={isOverridden ? "green" : "gray"}>{isOverridden ? "Overridden" : "Default"}</StatusPill>}
    >
      {multiline ? (
        <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={6} className={`${fieldClass} font-mono text-[12.5px]`} />
      ) : (
        <input value={value} onChange={(e) => setValue(e.target.value)} className={`${fieldClass} text-[13.5px]`} />
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleSave}
          disabled={pending}
          className="inline-flex h-8 items-center rounded-lg bg-text px-3.5 text-[12.5px] font-medium text-paper hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save"}
        </button>
        {isOverridden && (
          <button
            type="button"
            onClick={handleReset}
            disabled={pending}
            className="inline-flex h-8 items-center rounded-lg border border-line px-3 text-[12.5px] text-text-muted hover:bg-canvas hover:text-text disabled:opacity-50"
          >
            Reset to default
          </button>
        )}
        {dirty && !saved && <span className="text-[12px] text-amber">Unsaved changes</span>}
        {saved && <span className="text-[12px] text-chart-positive">Saved</span>}
        {error && <span className="text-[12px] text-red">{error}</span>}
      </div>
    </Panel>
  );
}
