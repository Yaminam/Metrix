import { authErrorMessage } from "@/lib/auth-errors";
import Link from "next/link";
import { signUp, signInWithGoogle } from "../login/actions";
import { ErrorBanner, SuccessBanner } from "@/components/ui/app-kit";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { AuthSubmit } from "@/features/auth/components/auth-submit";
import {
  AuthDivider,
  EmailField,
  authPrimaryButtonClass,
  authSecondaryButtonClass,
} from "@/features/auth/components/auth-fields";
import { GoogleIcon } from "@/features/auth/components/google-icon";
import { PasswordField } from "@/features/auth/components/password-field";
import { SignupTracker } from "@/features/auth/components/signup-tracker";
import { PendingDomain } from "@/features/auth/components/pending-domain";

export const metadata = { robots: { index: false, follow: true } };

export default async function SignupPage(props: {
  searchParams: Promise<{ error?: string; check_email?: string; domain?: string }>;
}) {
  const { error, check_email, domain } = await props.searchParams;

  return (
    <AuthShell>
      {domain && <PendingDomain domain={domain} />}
      <h1 className="mx-title text-[32px] text-text">
        Create your account
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">
        {domain ? (
          <>
            Sign up, then add <span className="font-medium text-text">{domain}</span> as your first tracked brand.
          </>
        ) : (
          "Start your free trial. No card required."
        )}
      </p>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={authErrorMessage(error) ?? ""} />
        </div>
      )}
      {check_email && (
        <div className="mt-5">
          <SuccessBanner message="Check your email to confirm your account." />
          <SignupTracker />
        </div>
      )}

      <form action={signInWithGoogle} className="mt-8">
        <button type="submit" className={authSecondaryButtonClass}>
          <GoogleIcon />
          Continue with Google
        </button>
      </form>

      <AuthDivider />

      <form action={signUp} className="space-y-3">
        <p className="text-xs text-text-muted">Enter your email to create an account</p>
        <EmailField />
        <PasswordField placeholder="Password (8+ characters)" minLength={8} autoComplete="new-password" />
        <AuthSubmit label="Create account" className={`${authPrimaryButtonClass} mt-1`} />
      </form>

      <p className="mt-8 text-sm text-text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-text underline-offset-4 hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
