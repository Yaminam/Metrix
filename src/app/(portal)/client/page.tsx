import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { clientBrands, clientEmail } from "@/server/workspace/client-portal";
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
    <main className="app-atmosphere min-h-screen">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <Link href="/" aria-label="Metrix home" className="inline-flex">
          <Logo markClassName="h-4 w-auto" textClassName="text-[21px]" />
        </Link>
        <p className="mt-12 text-[11px] font-semibold uppercase tracking-[0.2em] text-signal-strong">Client portal</p>
        <h1 className="mt-2 font-display text-[34px] font-extrabold leading-[1.05] tracking-[-0.035em] text-text">Your AI visibility reports</h1>
        <p className="mt-3 text-[15px] text-text-muted">Signed in as {user.email}. These reports are shared with you and are read-only.</p>
        {!clientEmail(user) ? (
          <p className="surface-panel mt-8 p-5 text-sm text-text">Confirm your email address first, using the link we sent when you signed up, then come back here.</p>
        ) : brands.length === 0 ? (
          <p className="surface-panel mt-8 p-5 text-sm text-text">
            No brands are shared with this email address. Ask your agency to invite {user.email}.{" "}
            <Link href="/dashboard" className="font-semibold text-signal-strong underline underline-offset-4">Go to your dashboard</Link>
          </p>
        ) : (
          <ul className="mt-8 space-y-3">
            {brands.map((b) => (
              <li key={b.accessId}>
                <Link
                  href={`/client/${b.projectId}`}
                  className="surface-panel group flex items-center justify-between gap-4 p-5 transition-[border-color,transform] hover:-translate-y-px hover:border-signal/40"
                >
                  <span className="min-w-0">
                    <span className="block font-display text-[17px] font-bold tracking-[-0.015em] text-text">{b.brandName}</span>
                    <span className="text-sm text-text-muted">
                      {b.domain ?? ""}
                      {agencies.get(b.orgId) ? ` · shared by ${agencies.get(b.orgId)}` : ""}
                    </span>
                  </span>
                  <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-text-faint transition-colors group-hover:text-signal-strong" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
