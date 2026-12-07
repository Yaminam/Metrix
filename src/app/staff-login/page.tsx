import { redirect } from "next/navigation";
import { UserRound } from "lucide-react";
import { ADMIN_BASE } from "@/lib/admin-path";
import { getStaffUser } from "@/lib/staff";
import { NoAnalytics } from "@/components/no-analytics";
import { AuthShell } from "@/components/landing/auth-shell";
import { AuthSubmit } from "@/components/landing/auth-submit";
import { authInputClass, authPrimaryButtonClass } from "@/components/landing/auth-fields";
import { PasswordField } from "@/components/landing/password-field";
import { adminSignIn } from "./actions";

// Only reachable as <ADMIN_PATH>/login: the proxy rewrites it here and 404s
// a direct request to /staff-login.
export const metadata = { title: "Control panel", robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  credentials: "Incorrect ID or password.",
  rate_limit: "Too many attempts. Try again in 15 minutes.",
  unavailable: "Sign-in is not configured on this server.",
};

export default async function ControlPanelLoginPage(props: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  if (await getStaffUser()) redirect(ADMIN_BASE);
  const { error, notice } = await props.searchParams;
  const message = error ? (ERRORS[error] ?? ERRORS.credentials) : null;

  return (
    <AuthShell>
      <NoAnalytics />
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">
        Control panel
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">Sign in with your control-panel ID and password.</p>

      {message && (
        <p role="alert" className="mt-5 rounded-lg bg-red-wash px-3.5 py-2.5 text-sm text-red">
          {message}
        </p>
      )}
      {!message && notice === "setup_done" && (
        <p role="status" className="mt-5 rounded-lg bg-canvas px-3.5 py-2.5 text-sm text-text">
          Password saved. Sign in with your ID and new password.
        </p>
      )}

      <form action={adminSignIn} className="mt-8 space-y-3">
        <div className="relative">
          <label htmlFor="id" className="sr-only">
            ID
          </label>
          <UserRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
          <input
            id="id"
            name="id"
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="ID"
            className={authInputClass}
          />
        </div>
        <PasswordField />
        <AuthSubmit label="Sign in" className={`${authPrimaryButtonClass} mt-1`} />
      </form>
    </AuthShell>
  );
}
