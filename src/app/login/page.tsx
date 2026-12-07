import { authErrorMessage } from "@/lib/auth-errors";
import Link from "next/link";
import { safeAdminNext } from "@/lib/admin-path";
import { signIn, signInWithGoogle } from "./actions";
import { ErrorBanner } from "@/components/ui";
import { AuthShell } from "@/components/landing/auth-shell";
import { AuthSubmit } from "@/components/landing/auth-submit";
import {
  AuthDivider,
  EmailField,
  authPrimaryButtonClass,
  authSecondaryButtonClass,
} from "@/components/landing/auth-fields";
import { GoogleIcon } from "@/components/landing/google-icon";
import { PasswordField } from "@/components/landing/password-field";

export const metadata = { robots: { index: false, follow: true } };

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await props.searchParams;
  const safeNext = safeAdminNext(next);

  return (
    <AuthShell>
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">
        Welcome back
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">Log in to your MentionIndex account.</p>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={authErrorMessage(error) ?? ""} />
        </div>
      )}

      <form action={signInWithGoogle} className="mt-8">
        <button type="submit" className={authSecondaryButtonClass}>
          <GoogleIcon />
          Continue with Google
        </button>
      </form>

      <AuthDivider />

      <form action={signIn} className="space-y-3">
        {safeNext && <input type="hidden" name="next" value={safeNext} />}
        <p className="text-xs text-text-muted">Enter your email and password to log in</p>
        <EmailField />
        <PasswordField />
        <AuthSubmit label="Continue with email" className={`${authPrimaryButtonClass} mt-1`} />
      </form>

      <p className="mt-4 text-sm text-text-muted">
        <Link href="/forgot-password" className="font-medium text-text underline-offset-4 hover:underline">
          Forgot your password?
        </Link>
      </p>

      <p className="mt-4 text-sm text-text-muted">
        No account?{" "}
        <Link href="/signup" className="font-medium text-text underline-offset-4 hover:underline">
          Create one
        </Link>
      </p>
    </AuthShell>
  );
}
