import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/login/actions";
import { ErrorBanner } from "@/components/ui";
import { AuthShell } from "@/components/landing/auth-shell";
import { hasAcceptedTerms, safeNextPath } from "@/lib/terms-acceptance";
import { AcceptTermsForm } from "./accept-terms-form";
import { suggestUsername, usernameOf } from "@/lib/username";

export const metadata = { title: "Agree to the terms", robots: { index: false } };

export default async function AcceptTermsPage(props: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next: rawNext, error } = await props.searchParams;
  const next = safeNextPath(rawNext);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (hasAcceptedTerms(user)) redirect(next);

  const meta = user.user_metadata ?? {};
  const email = user.email ?? "";
  const name: string = meta.full_name ?? meta.name ?? email.split("@")[0];
  const avatarUrl: string | undefined = meta.avatar_url ?? meta.picture;
  const suggestedUsername = usernameOf(meta) ?? suggestUsername(meta.full_name ?? meta.name, email);

  return (
    <AuthShell>
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-text">
        One last step
        <span className="block text-text-muted">to get started</span>
      </h1>
      <p className="mt-2 text-[15px] text-text-muted">Pick a username, then agree to the terms.</p>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={error} />
        </div>
      )}

      <div className="mt-8 flex items-center gap-3.5 rounded-xl border border-line bg-canvas/50 p-4">
        {avatarUrl ? (
          // Provider avatars (e.g. Google) come from arbitrary hosts, so a plain img, not next/image.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="h-11 w-11 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-signal-wash text-base font-semibold text-text uppercase">
            {name.charAt(0)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-text">{name}</p>
          <p className="truncate text-xs text-text-muted">{email}</p>
        </div>
      </div>

      <AcceptTermsForm next={next} suggestedUsername={suggestedUsername} />

      <form action={signOut} className="mt-8">
        <p className="text-sm text-text-muted">
          Not you?{" "}
          <button type="submit" className="font-medium text-text underline-offset-4 hover:underline">
            Sign out
          </button>
        </p>
      </form>
    </AuthShell>
  );
}
