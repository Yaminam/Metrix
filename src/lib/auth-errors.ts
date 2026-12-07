// Auth redirects carry a short error CODE in the query string, never free text.
// A free-text ?error= would let anyone craft a link that shows arbitrary words
// inside our login page (content spoofing), and raw provider messages such as
// "Email not confirmed" would tell an attacker which addresses have accounts.

export const AUTH_ERRORS = {
  credentials: "Incorrect email or password. If you just signed up, confirm your email first.",
  rate_limit: "Too many attempts. Wait a few minutes and try again.",
  signup_rate_limit: "Too many sign-ups from this connection. Try again later.",
  weak_password: "That password is too weak. Use at least 8 characters with a mix of letters and numbers.",
  signup_failed: "We couldn't create that account. If you already have one, log in or reset your password.",
  google: "Could not start Google sign-in. Try again.",
  reset_failed: "We couldn't update your password. The link may have expired: request a new one.",
  cancelled: "Sign-in was not completed. Please try again.",
  interrupted: "That sign-in attempt expired or was interrupted. Please try signing in again.",
  link_expired: "That link has expired or was already used. Please request a new one.",
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERRORS;

/** Message for a ?error= value: known codes only, anything else becomes a generic line. */
export function authErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return Object.hasOwn(AUTH_ERRORS, code) ? AUTH_ERRORS[code as AuthErrorCode] : "Something went wrong. Please try again.";
}

export function isWeakPasswordError(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "weak_password" || /password/i.test(error.message ?? ""));
}
