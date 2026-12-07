import { authErrorMessage } from "@/lib/auth-errors";
import { ArrowRight } from "lucide-react";
import { updatePassword } from "../../login/actions";
import { ErrorBanner } from "@/components/ui";
import { AuthShell } from "@/components/landing/auth-shell";
import { authPrimaryButtonClass } from "@/components/landing/auth-fields";
import { PasswordField } from "@/components/landing/password-field";

export default async function ResetPasswordPage(props: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await props.searchParams;

  return (
    <AuthShell>
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">
        Set a new password
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">Choose a new password for your account.</p>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={authErrorMessage(error) ?? ""} />
        </div>
      )}

      <form action={updatePassword} className="mt-8 space-y-3">
        <PasswordField placeholder="New password (8+ characters)" minLength={8} autoComplete="new-password" />
        <button type="submit" className={`${authPrimaryButtonClass} mt-1`}>
          Update password
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>
    </AuthShell>
  );
}
