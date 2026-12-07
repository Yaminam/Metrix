import { authErrorMessage } from "@/lib/auth-errors";
import { ArrowRight } from "lucide-react";
import { updatePassword } from "../../login/actions";
import { ErrorBanner } from "@/components/ui/app-kit";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { authPrimaryButtonClass } from "@/features/auth/components/auth-fields";
import { PasswordField } from "@/features/auth/components/password-field";

export default async function ResetPasswordPage(props: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await props.searchParams;

  return (
    <AuthShell>
      <h1 className="mx-title text-[32px] text-text">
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
