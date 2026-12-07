"use client";

import { useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { ArrowRight, AtSign, Check } from "lucide-react";
import { authPrimaryButtonClass } from "@/components/landing/auth-fields";
import { USERNAME_MAX, validateUsername } from "@/lib/username";
import { acceptTerms } from "./actions";

function ContinueButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className={`${authPrimaryButtonClass} mt-6 disabled:pointer-events-none disabled:opacity-40`}
    >
      {pending ? "Saving…" : "Continue"}
      {!pending && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
    </button>
  );
}

const legalLinkClass = "font-medium text-text underline underline-offset-2 hover:text-text-muted";

export function AcceptTermsForm({ next, suggestedUsername }: { next: string; suggestedUsername: string }) {
  const [agreed, setAgreed] = useState(false);
  const [username, setUsername] = useState(suggestedUsername);
  const [touched, setTouched] = useState(false);

  const trimmed = username.trim();
  // Blank is allowed (the account name is used instead); anything typed must be valid.
  const problem = trimmed ? validateUsername(trimmed) : null;
  const showProblem = problem && (touched || trimmed.length >= 3);

  return (
    <form action={acceptTerms} className="mt-4">
      <input type="hidden" name="next" value={next} />

      <div className="rounded-xl border border-line p-4">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="username" className="text-sm font-medium text-text">
            Choose your username
          </label>
          <span className="text-xs text-text-faint">Optional</span>
        </div>
        <div
          className={`mt-2 flex h-11 items-center gap-2 rounded-lg border bg-paper px-3 transition-[border-color,box-shadow] focus-within:shadow-[0_0_0_3px_var(--color-signal-wash)] ${
            showProblem ? "border-red/60" : trimmed && !problem ? "border-chart-positive/50" : "border-line focus-within:border-signal"
          }`}
        >
          <AtSign className="h-4 w-4 shrink-0 text-text-faint" />
          <input
            id="username"
            name="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ""))}
            onBlur={() => setTouched(true)}
            placeholder="your.name"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={USERNAME_MAX}
            aria-invalid={Boolean(showProblem)}
            aria-describedby="username-help"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-text placeholder:text-text-faint focus:outline-none"
          />
          {trimmed && !problem && <Check className="h-4 w-4 shrink-0 text-chart-positive" strokeWidth={2.5} />}
        </div>
        <p id="username-help" className={`mt-2 text-xs ${showProblem ? "text-red" : "text-text-faint"}`}>
          {showProblem
            ? problem
            : trimmed
              ? `This is how you'll appear in MentionIndex. You can change it later.`
              : "Leave blank to use your account name."}
        </p>
      </div>

      <label
        className={`mt-3 flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
          agreed ? "border-signal bg-signal-wash/40" : "border-line hover:border-text-faint/50"
        }`}
      >
        <span className="relative mt-0.5 flex h-5 w-5 shrink-0">
          <input
            type="checkbox"
            name="agree"
            required
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-line bg-paper transition-colors checked:border-text checked:bg-text focus-visible:shadow-[0_0_0_3px_var(--color-signal-wash)] focus-visible:outline-none"
          />
          <Check className="pointer-events-none absolute inset-0 m-auto hidden h-3.5 w-3.5 text-paper peer-checked:block" strokeWidth={3} />
        </span>
        <span className="text-sm leading-relaxed text-text-muted">
          I agree to the{" "}
          <Link href="/terms" target="_blank" className={legalLinkClass}>
            Terms of Use
          </Link>
          , acknowledge the{" "}
          <Link href="/privacy" target="_blank" className={legalLinkClass}>
            Privacy Policy
          </Link>
          , and confirm I&apos;m at least 18 years old.
        </span>
      </label>
      <ContinueButton disabled={!agreed || Boolean(problem)} />
    </form>
  );
}
