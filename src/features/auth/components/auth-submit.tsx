"use client";

import { useFormStatus } from "react-dom";
import { ArrowRight, LoaderCircle } from "lucide-react";

/**
 * Submit button for the auth forms. Disables itself while the form's server
 * action is in flight so a second click can't double-submit.
 */
export function AuthSubmit({
  label,
  pendingLabel,
  className,
}: {
  label: string;
  pendingLabel?: string;
  className: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className={`${className} disabled:cursor-not-allowed disabled:opacity-70`}
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? (
        <>
          {pendingLabel ?? `${label}…`}
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
        </>
      ) : (
        <>
          {label}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  );
}
