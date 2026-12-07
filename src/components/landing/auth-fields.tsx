import { Mail } from "lucide-react";

// Shared auth-form styling. Kept out of auth-shell.tsx ("use client") so the
// server-rendered login/signup pages can import the class strings directly.
// Everything is built on theme tokens so light and dark both work.

export const authPrimaryButtonClass =
  "group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#F05A36] px-5 text-[15px] font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_14px_30px_-16px_rgba(240,90,54,0.9)] transition-[background-color,transform] hover:bg-[#E14E2B] active:scale-[0.99]";

export const authSecondaryButtonClass =
  "flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-line bg-paper px-5 text-[14.5px] font-semibold text-text shadow-[0_1px_2px_rgba(23,26,31,0.05)] transition-[border-color,background-color,transform] hover:border-text/25 active:scale-[0.99]";

export const authInputClass =
  "h-12 w-full rounded-xl border border-line bg-paper pr-3 pl-10 text-sm text-text transition-[border-color,box-shadow] placeholder:text-text-faint hover:border-text-faint/50 focus:border-signal focus:ring-4 focus:ring-signal/15 focus:outline-none";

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
