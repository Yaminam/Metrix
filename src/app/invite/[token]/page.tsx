import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { AuthShell } from "@/components/landing/auth-shell";
import { authPrimaryButtonClass, authSecondaryButtonClass } from "@/components/landing/auth-fields";
import { ErrorBanner } from "@/components/ui";
import { INVITE_ERROR_COPY, hashInviteToken, looksLikeInviteToken, maskEmail } from "@/lib/team/invites";
import { acceptInviteAction } from "./actions";

// The link is the credential: never index it, never send it onward in a Referer header.
export const metadata = { title: "Workspace invitation", robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" as const };

export default async function InvitePage(props: { params: Promise<{ token: string }>; searchParams: Promise<{ e?: string }> }) {
  const { token } = await props.params;
  const { e } = await props.searchParams;
  // Only known codes are shown, never free text from the URL.
  const errorCopy = e && Object.hasOwn(INVITE_ERROR_COPY, e) ? INVITE_ERROR_COPY[e] : null;

  const invite = looksLikeInviteToken(token) ? await lookup(token) : null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!invite) {
    return (
      <AuthShell>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">This invitation isn&apos;t valid</h1>
        <p className="mt-2 text-[15px] text-text-muted">It may have expired, been used already, or been cancelled. Ask the person who invited you to send a new one.</p>
        <Link href="/login" className={`${authSecondaryButtonClass} mt-6`}>
          Go to sign in
        </Link>
      </AuthShell>
    );
  }

  const roleText = invite.role === "admin" ? "an admin" : "a member";
  const matches = Boolean(user?.email && user.email.toLowerCase() === invite.email);

  return (
    <AuthShell>
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">Join {invite.orgName}</h1>
      <p className="mt-2 text-[15px] text-text-muted">
        You&apos;ve been invited to {invite.orgName} on MentionIndex as {roleText}. The invitation is for <span className="font-medium text-text">{maskEmail(invite.email)}</span>.
      </p>
      {errorCopy && (
        <div className="mt-5">
          <ErrorBanner message={errorCopy} />
        </div>
      )}

      {!user && (
        <div className="mt-6 space-y-3">
          <p className="text-[14px] text-text-muted">Sign in, or create an account, with the email address this invitation was sent to. You&apos;ll see the invitation on your dashboard right after.</p>
          <Link href="/login" className={authPrimaryButtonClass}>
            Sign in
          </Link>
          <Link href="/signup" className={authSecondaryButtonClass}>
            Create an account
          </Link>
        </div>
      )}

      {user && matches && (
        <form action={acceptInviteAction} className="mt-6">
          <input type="hidden" name="token" value={token} />
          <button type="submit" className={authPrimaryButtonClass}>
            Accept invitation
          </button>
        </form>
      )}

      {user && !matches && (
        <div className="mt-6 space-y-3">
          <p className="text-[14px] text-text-muted">You&apos;re signed in as {maskEmail(user.email ?? "")}, which isn&apos;t the address this invitation was sent to. Sign out and sign in with the right one.</p>
          <Link href="/dashboard" className={authSecondaryButtonClass}>
            Back to my dashboard
          </Link>
        </div>
      )}
    </AuthShell>
  );
}

async function lookup(token: string) {
  const { data } = await createServiceClient()
    .from("org_invites")
    .select("email, role, expires_at, accepted_at, revoked_at, orgs(name)")
    .eq("token_hash", hashInviteToken(token))
    .maybeSingle();
  if (!data || data.accepted_at || data.revoked_at || new Date(data.expires_at as string).getTime() <= Date.now()) return null;
  const org = data.orgs as unknown as { name: string } | { name: string }[] | null;
  const orgName = (Array.isArray(org) ? org[0]?.name : org?.name) ?? "a workspace";
  return { email: data.email as string, role: data.role as "admin" | "member", orgName };
}
