import Link from "next/link";
import { requestPasswordReset } from "../login/actions";
import { SuccessBanner } from "@/components/ui";
import { AuthShell } from "@/components/landing/auth-shell";
import { AuthSubmit } from "@/components/landing/auth-submit";
import { AuthDivider, EmailField, authPrimaryButtonClass } from "@/components/landing/auth-fields";

export const metadata = { robots: { index: false, follow: true } };

export default async function ForgotPasswordPage(props: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await props.searchParams;

  return (
    <AuthShell>
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">
        Reset your password
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">Enter your email and we&apos;ll send a link to reset it.</p>

      {sent && (
        <div className="mt-5">
          <SuccessBanner message="If that email has an account, a reset link is on its way. Check your inbox." />
        </div>
      )}

      <AuthDivider />

      <form action={requestPasswordReset} className="space-y-3">
        <EmailField />
        <AuthSubmit label="Send reset link" className={`${authPrimaryButtonClass} mt-1`} />
      </form>

      <p className="mt-8 text-sm text-text-muted">
        <Link href="/login" className="font-medium text-text underline-offset-4 hover:underline">
          Back to login
        </Link>
      </p>
    </AuthShell>
  );
}
