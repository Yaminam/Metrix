import { Lock } from "lucide-react";
import { NoAnalytics } from "@/components/no-analytics";
import { AuthShell } from "@/components/landing/auth-shell";
import { AuthSubmit } from "@/components/landing/auth-submit";
import { authInputClass, authPrimaryButtonClass } from "@/components/landing/auth-fields";
import { PasswordField } from "@/components/landing/password-field";
import { accountForSetupToken, MIN_PASSWORD_LENGTH } from "@/lib/staff-accounts";
import { completeStaffSetup } from "./actions";

// Only reachable as <ADMIN_PATH>/setup: the proxy rewrites it here and 404s
// a direct request to /staff-login/setup. The token is in the URL, so the page
// sends no referrer anywhere.
export const metadata = { title: "Set up your control-panel account", robots: { index: false, follow: false }, referrer: "no-referrer" };

const ERRORS: Record<string, string> = {
  length: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
  mismatch: "The two passwords don't match.",
  rate_limit: "Too many attempts. Try again in 15 minutes.",
};

export default async function StaffSetupPage(props: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token = "", error } = await props.searchParams;
  const account = error === "invalid" ? null : await accountForSetupToken(token);

  if (!account) {
    return (
      <AuthShell>
        <NoAnalytics />
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">Link not valid</h1>
        <p className="mt-2 text-[15px] text-text-muted">
          This setup link has expired or was already used. Ask a super admin for a new one.
        </p>
      </AuthShell>
    );
  }

  const message = error ? (ERRORS[error] ?? null) : null;
  return (
    <AuthShell>
      <NoAnalytics />
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">Choose your password</h1>
      <p className="mt-2 text-[15px] text-text-muted">
        You&apos;ll sign in to the control panel as <span className="font-medium text-text">{account.login_id}</span>.
      </p>

      {message && (
        <p role="alert" className="mt-5 rounded-lg bg-red-wash px-3.5 py-2.5 text-sm text-red">
          {message}
        </p>
      )}

      <form action={completeStaffSetup} className="mt-8 space-y-3">
        <input type="hidden" name="token" value={token} />
        <PasswordField label="New password" placeholder={`New password (${MIN_PASSWORD_LENGTH}+ characters)`} minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" />
        <div className="relative">
          <label htmlFor="confirm" className="sr-only">
            Confirm password
          </label>
          <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
          <input
            id="confirm"
            name="confirm"
            type="password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            autoComplete="new-password"
            placeholder="Confirm password"
            className={authInputClass}
          />
        </div>
        <AuthSubmit label="Save password" className={`${authPrimaryButtonClass} mt-1`} />
      </form>
    </AuthShell>
  );
}
