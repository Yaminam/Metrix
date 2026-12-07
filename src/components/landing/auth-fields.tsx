import { Mail } from "lucide-react";

// Shared auth-form styling. Kept out of auth-shell.tsx ("use client") so the
// server-rendered login/signup pages can import the class strings directly.
// Everything is built on theme tokens so light and dark both work.

export const authPrimaryButtonClass =
  "group flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-text px-4 text-sm font-medium text-paper transition-[background-color,transform] hover:bg-text/85 active:scale-[0.99]";

export const authSecondaryButtonClass =
  "flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-text shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[background-color,transform] hover:bg-canvas active:scale-[0.99]";

export const authInputClass =
  "h-11 w-full rounded-xl border border-line bg-paper/70 pr-3 pl-10 text-sm text-text transition-[border-color,box-shadow] placeholder:text-text-faint hover:border-text-faint/50 focus:border-brand focus:ring-3 focus:ring-brand/15 focus:outline-none";

export function EmailField() {
  return (
    <div className="relative">
      <label htmlFor="email" className="sr-only">
        Email
      </label>
      <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
      <input
        id="email"
        type="email"
        name="email"
        required
        autoComplete="email"
        placeholder="you@company.com"
        className={authInputClass}
      />
    </div>
  );
}

export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent to-line" />
      <span className="font-mono text-[11px] tracking-widest text-text-faint uppercase">or</span>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent to-line" />
    </div>
  );
}
