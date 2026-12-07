import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Building2, CalendarDays, Check, CreditCard, KeyRound, Mail, ShieldAlert, Sparkles, UserRound } from "lucide-react";
import { createClient } from "@/server/supabase/server";
import { LightHeader } from "@/features/workspace/components/light-header";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { GoogleIcon } from "@/features/auth/components/google-icon";
import { UsernameForm, PasswordForm } from "@/features/account/components/account-forms";
import { DeleteAccountSection } from "@/features/settings/components/data-privacy-card";
import { accountName, suggestUsername, usernameOf } from "@/lib/username";
import { getCreditsSummary } from "@/server/runs/progress";
import { formatCredits } from "@/lib/billing/commercials";
import { ENGINE_META } from "@/config/engines";
import { SettingsNav, SettingsRow as Row, SettingsSection as Section } from "@/components/ui/settings-layout";

export const metadata = { title: "Account" };

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

const SECTIONS = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "security", label: "Sign-in & security", icon: KeyRound },
  { id: "plan", label: "Plan & billing", icon: CreditCard },
  { id: "workspaces", label: "Workspaces", icon: Building2 },
  { id: "danger", label: "Delete account", icon: ShieldAlert, danger: true },
] as const;

export default async function AccountPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/account");

  const email = user.email ?? "";
  const providers = new Set((user.identities ?? []).map((i) => i.provider));
  const hasPassword = providers.has("email");
  const hasGoogle = providers.has("google");
  const displayName = usernameOf(user.user_metadata) ?? accountName(user.user_metadata);

  const [{ data: memberships }, { data: account }] = await Promise.all([
    supabase.from("org_members").select("role, orgs(id, name)").eq("user_id", user.id),
    supabase.from("billing_accounts").select("id, plan, paid_through, trial_ends_at").eq("owner_id", user.id).maybeSingle(),
  ]);
  const workspaces = (memberships ?? [])
    .map((m) => {
      const org = (Array.isArray(m.orgs) ? m.orgs[0] : m.orgs) as { id: string; name: string } | null;
      return org ? { id: org.id, name: org.name, role: m.role as string } : null;
    })
    .filter((w): w is { id: string; name: string; role: string } => Boolean(w))
    .sort((a, b) => a.name.localeCompare(b.name));
  const plan = (account?.plan as string | undefined) ?? "trial";
  const isTrial = plan === "trial";
  const planName = isTrial ? "Free trial" : plan.charAt(0).toUpperCase() + plan.slice(1);
  const credits = account ? await getCreditsSummary(account.id as string).catch(() => null) : null;
  const creditsLeft = credits ? Math.max(0, credits.balance) : null;
  const creditPct = credits && credits.monthlyGrant > 0 ? Math.min(100, Math.round(((creditsLeft ?? 0) / credits.monthlyGrant) * 100)) : null;
  const owned = workspaces.filter((w) => w.role === "owner").length;

  return (
    <div className="app-atmosphere workspace-ui relative min-h-screen overflow-x-clip">
      <LightHeader userEmail={email} maxWidth="max-w-6xl" />

      <main className="relative z-10 mx-auto max-w-6xl px-4 pt-8 pb-24 sm:px-6 sm:pt-10">
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-muted transition-colors hover:text-text">
          <ArrowLeft className="h-4 w-4" />All workspaces
        </Link>

        {/* Hero */}
        <section className="relative isolate mt-4 overflow-hidden rounded-[28px] border border-line bg-paper px-6 py-8 shadow-[0_40px_80px_-56px_rgba(23,26,31,0.45)] sm:px-10 sm:py-10">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-20 opacity-[0.14] blur-[70px]"
            style={{
              backgroundImage: `radial-gradient(45% 60% at 8% 0%, ${ENGINE_META.gemini.colorVar}, transparent 60%), radial-gradient(40% 55% at 92% 0%, ${ENGINE_META.chatgpt.colorVar}, transparent 60%), radial-gradient(45% 55% at 70% 110%, ${ENGINE_META.grok.colorVar}, transparent 65%)`,
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--color-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line)_1px,transparent_1px)] bg-[size:48px_48px] opacity-50 [mask-image:radial-gradient(ellipse_80%_80%_at_20%_0%,black,transparent)]"
          />
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-5">
              <span className="rounded-full p-1 ring-1 ring-line shadow-[0_12px_30px_-12px_rgba(23,26,31,0.45)]">
                <EntityAvatar name={email} text={(displayName ?? email).slice(0, 1).toUpperCase()} size="xl" shape="circle" className="!h-16 !w-16 !text-[22px]" />
              </span>
              <div className="min-w-0">
                <h1 className="font-display truncate text-[28px] leading-tight font-bold tracking-[-0.04em] text-text sm:text-[34px]">{displayName ?? email}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-text-muted">
                  <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{email}</span>
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />Joined {formatDate(user.created_at)}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ring-1 ring-inset ${isTrial ? "bg-amber-wash text-amber ring-amber/25" : "bg-text text-paper ring-text"}`}>
                    <Sparkles className="h-3 w-3" />{planName}
                  </span>
                  {hasGoogle && <span className="inline-flex items-center gap-1.5 rounded-full bg-paper px-2.5 py-1 text-[11.5px] font-medium text-text ring-1 ring-line ring-inset"><GoogleIcon className="h-3 w-3" />Google</span>}
                  {hasPassword && <span className="inline-flex items-center gap-1.5 rounded-full bg-paper px-2.5 py-1 text-[11.5px] font-medium text-text ring-1 ring-line ring-inset"><KeyRound className="h-3 w-3" />Password</span>}
                </div>
              </div>
            </div>
            <dl className="grid shrink-0 grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-paper/80 backdrop-blur">
              {[
                { label: "Workspaces", value: String(workspaces.length) },
                { label: "You own", value: String(owned) },
                { label: "Credits left", value: creditsLeft != null ? formatCredits(Math.floor(creditsLeft)) : "—" },
              ].map((s) => (
                <div key={s.label} className="px-5 py-3.5 text-center">
                  <dt className="text-[11px] text-text-muted">{s.label}</dt>
                  <dd className="mt-0.5 text-[20px] font-bold tracking-tight text-text tabular-nums">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <SettingsNav items={SECTIONS} label="Account sections" />

          <div className="min-w-0 space-y-6">
            <Section id="profile" title="Profile" description="How you appear across Metrix.">
              <div className="divide-y divide-line">
                <Row label="Display name" hint="Shown in greetings and to your teammates.">
                  <UsernameForm current={usernameOf(user.user_metadata) ?? suggestUsername(accountName(user.user_metadata) ?? undefined, email)} />
                </Row>
                <Row label="Email" hint="Used to sign in and for billing emails.">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] text-text">{email}</span>
                    {user.email_confirmed_at && <span className="inline-flex items-center gap-1 rounded-full bg-signal-wash px-2 py-0.5 text-[11px] font-medium text-chart-positive"><Check className="h-3 w-3" />Verified</span>}
                  </div>
                  <p className="mt-1.5 text-[12px] text-text-faint">To change it, <Link href="/contact" className="underline underline-offset-4 hover:text-text">contact support</Link>.</p>
                </Row>
              </div>
            </Section>

            <Section id="security" title="Sign-in & security" description="The ways you can get into your account.">
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
                <li className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-canvas ring-1 ring-line"><GoogleIcon className="h-4 w-4" /></span>
                    <span>
                      <span className="block text-[13.5px] font-medium text-text">Google</span>
                      <span className="block text-[12px] text-text-muted">{hasGoogle ? `Signed in as ${email}` : "Not connected"}</span>
                    </span>
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${hasGoogle ? "bg-signal-wash text-chart-positive" : "bg-canvas text-text-faint"}`}>{hasGoogle ? "Connected" : "Off"}</span>
                </li>
                <li className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-canvas ring-1 ring-line"><KeyRound className="h-4 w-4 text-text-muted" /></span>
                    <span>
                      <span className="block text-[13.5px] font-medium text-text">Email & password</span>
                      <span className="block text-[12px] text-text-muted">{hasPassword ? `Last signed in ${formatDate(user.last_sign_in_at)}` : "Add a password to sign in without Google"}</span>
                    </span>
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${hasPassword ? "bg-signal-wash text-chart-positive" : "bg-canvas text-text-faint"}`}>{hasPassword ? "On" : "Not set"}</span>
                </li>
              </ul>
              <div className="mt-6">
                <p className="text-[13.5px] font-medium text-text">{hasPassword ? "Change password" : "Add a password"}</p>
                <p className="mt-0.5 mb-3 text-[12px] text-text-muted">At least 8 characters.</p>
                <PasswordForm hasPassword={hasPassword} />
              </div>
            </Section>

            <Section id="plan" title="Plan & billing" description="One plan and credit balance for every workspace you own.">
              <div className="relative overflow-hidden rounded-2xl bg-[#171A1F] p-6 text-white ring-1 ring-white/10">
                <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-engine-gemini)_45%,transparent),transparent_65%)] opacity-60 blur-2xl" />
                <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-10 h-56 w-56 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-chart-positive)_40%,transparent),transparent_65%)] opacity-40 blur-2xl" />
                <div className="relative flex flex-wrap items-start justify-between gap-5">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-white/50 uppercase">Current plan</p>
                    <p className="font-display mt-1.5 text-[28px] leading-none font-bold tracking-[-0.03em]">{planName}</p>
                    <p className="mt-2 text-[12.5px] text-white/60">
                      {isTrial
                        ? account?.trial_ends_at ? `Trial ends ${formatDate(account.trial_ends_at as string)}` : "Upgrade to unlock every engine"
                        : account?.paid_through ? `Covered through ${formatDate(account.paid_through as string)}` : "Active"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href="/billing#plans" className="inline-flex h-10 items-center rounded-xl border border-white/20 px-4 text-[13px] font-medium text-white transition-colors hover:bg-white/10">
                      {isTrial ? "See plans" : "Change plan"}
                    </Link>
                    <Link href="/billing" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-[13px] font-semibold text-[#171A1F] transition-opacity hover:opacity-90">
                      Billing<ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
                {creditsLeft != null && (
                  <div className="relative mt-6 border-t border-white/10 pt-5">
                    <div className="flex items-baseline justify-between text-[12.5px] text-white/60">
                      <span>Credits left this cycle</span>
                      <span>
                        <span className="text-[15px] font-semibold text-white tabular-nums">{formatCredits(Math.floor(creditsLeft))}</span>
                        {credits && credits.monthlyGrant > 0 && !isTrial && <span className="tabular-nums"> / {formatCredits(credits.monthlyGrant)}</span>}
                      </span>
                    </div>
                    {creditPct != null && !isTrial && (
                      <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full rounded-full bg-[#F05A36]" style={{ width: `${creditPct}%` }} />
                      </span>
                    )}
                    {credits?.nextReset && <p className="mt-2 text-[11.5px] text-white/45">Refills {formatDate(credits.nextReset)} · shared by all your workspaces</p>}
                  </div>
                )}
              </div>
            </Section>

            <Section id="workspaces" title="Workspaces" description="Every workspace you belong to, and your role in it.">
              {workspaces.length === 0 ? (
                <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
                  <Building2 className="h-6 w-6 text-text-faint" />
                  <p className="mt-3 text-[14px] font-medium text-text">No workspaces yet</p>
                  <Link href="/dashboard" className="mt-3 text-[13px] font-medium text-text underline underline-offset-4">Create your first workspace</Link>
                </div>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {workspaces.map((ws) => (
                    <li key={ws.id}>
                      <Link href={`/orgs/${ws.id}/settings`} className="group flex items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3.5 transition-[border-color,box-shadow] hover:border-text-faint/50 hover:shadow-[0_16px_32px_-24px_rgba(23,26,31,0.45)]">
                        <span className="flex min-w-0 items-center gap-3">
                          <EntityAvatar name={ws.name} size="md" />
                          <span className="min-w-0">
                            <span className="block truncate text-[14px] font-medium text-text">{ws.name.trim()}</span>
                            <span className="block text-[12px] text-text-muted capitalize">{ws.role}{ws.role === "owner" && !isTrial ? ` · on your ${planName} plan` : ""}</span>
                          </span>
                        </span>
                        <span className="shrink-0 text-[12px] font-medium text-text-faint transition-colors group-hover:text-text">Settings →</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section id="danger" title="Delete account" description="Permanently remove your login and the workspaces only you use." tone="danger">
              <DeleteAccountSection email={email} />
            </Section>
          </div>
        </div>
      </main>
    </div>
  );
}
