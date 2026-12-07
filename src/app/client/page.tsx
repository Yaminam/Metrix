import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { clientBrands, clientEmail } from "@/lib/client-portal";
import { loadBranding } from "@/lib/reports/branding";

export const metadata = { title: "Client portal", robots: { index: false, follow: false } };

// Read-only client portal: the brands an agency shared with this signed-in client (see lib/client-portal.ts).
export default async function ClientHome() {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/login?next=/client");
  const db = createServiceClient();
  const brands = await clientBrands(db, user);
  const agencies = new Map<string, string | null>();
  for (const b of brands) if (!agencies.has(b.orgId)) agencies.set(b.orgId, (await loadBranding(db, b.orgId)).displayName);

  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-canvas px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-text">Your AI visibility reports</h1>
      <p className="mt-1 text-sm text-text-muted">Signed in as {user.email}. These reports are shared with you and are read-only.</p>
      {!clientEmail(user) ? (
        <p className="mt-8 rounded-xl border border-line bg-paper p-5 text-sm text-text">Confirm your email address first, using the link we sent when you signed up, then come back here.</p>
      ) : brands.length === 0 ? (
        <p className="mt-8 rounded-xl border border-line bg-paper p-5 text-sm text-text">
          No brands are shared with this email address. Ask your agency to invite {user.email}.{" "}
          <Link href="/dashboard" className="font-medium underline underline-offset-4">Go to your dashboard</Link>
        </p>
      ) : (
        <ul className="mt-8 space-y-3">
          {brands.map((b) => (
            <li key={b.accessId}>
              <Link href={`/client/${b.projectId}`} className="block rounded-xl border border-line bg-paper p-5 transition-colors hover:border-text-faint/50">
                <span className="block text-base font-semibold text-text">{b.brandName}</span>
                <span className="text-sm text-text-muted">
                  {b.domain ?? ""}
                  {agencies.get(b.orgId) ? ` · shared by ${agencies.get(b.orgId)}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
