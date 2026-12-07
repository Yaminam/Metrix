"use client";

import { useActionState, useState } from "react";
import { Check, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { changePassword, updateUsername, type FormResult } from "@/app/(workspace)/account/actions";
import { USERNAME_MAX } from "@/lib/username";

const input =
  "h-10 w-full rounded-xl border border-line bg-paper px-3.5 text-[14px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-signal/20";
const primary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-text px-4 text-[13px] font-semibold text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-text-faint disabled:ring-1 disabled:ring-line";

function Result({ state }: { state: FormResult }) {
  if (!state) return null;
  return (
    <p role="status" className={`flex items-center gap-1.5 text-[12.5px] ${state.ok ? "text-chart-positive" : "text-red"}`}>
      {state.ok && <Check className="h-3.5 w-3.5" />}
      {state.message}
    </p>
  );
}

export function UsernameForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState(updateUsername, null);
  const [value, setValue] = useState(current);
  return (
    <form action={action} className="space-y-2">
      <label htmlFor="username" className="sr-only">Display name</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="username" name="username" value={value} onChange={(e) => setValue(e.target.value)} maxLength={USERNAME_MAX} autoComplete="username" className={input} />
        <button type="submit" disabled={pending || !value.trim() || value.trim() === current} className={`${primary} shrink-0`}>
          {pending && <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" />}Save
        </button>
      </div>
      <p className="text-[11.5px] text-text-faint">Letters, numbers, dots, underscores and hyphens.</p>
      <Result state={state} />
    </form>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action, pending] = useActionState(changePassword, null);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="space-y-2.5">
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="relative">
          <input name="password" type={show ? "text" : "password"} minLength={8} required placeholder={hasPassword ? "New password" : "Password (8+ characters)"} autoComplete="new-password" className={`${input} pr-10`} />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute top-1/2 right-3 -translate-y-1/2 text-text-faint hover:text-text">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <input name="confirm" type={show ? "text" : "password"} minLength={8} required placeholder="Confirm password" autoComplete="new-password" className={input} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={primary}>
          {pending && <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" />}
          {hasPassword ? "Update password" : "Set password"}
        </button>
        <Result state={state} />
      </div>
    </form>
  );
}
