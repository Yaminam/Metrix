import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Building2, CreditCard, Database, KeyRound, Palette, Sparkles, Tag, Trash2, Users } from "lucide-react";
import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { getUserWorkspaces, getLastViewedProject } from "@/server/workspace/project-context";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { ErrorBanner } from "@/components/ui/app-kit";
import { EntityAvatar } from "@/components/ui/entity-avatar";
import { SettingsNav, SettingsRow, SettingsSection } from "@/components/ui/settings-layout";
import { BrandDangerZone } from "@/features/settings/components/brand-danger-zone";
import { DataPrivacyCard } from "@/features/settings/components/data-privacy-card";
import { TeamCard } from "@/features/settings/components/team-card";
import { loadTeam } from "@/server/team/load";
import { BrandingCard } from "@/features/settings/components/branding-card";
import { ApiKeysCard } from "@/features/settings/components/api-keys-card";
import { SITE_URL } from "@/config/site";
import { loadBranding } from "@/lib/reports/branding";
import { reportsAllowed } from "@/lib/reports/plan-gate";
import { accountOwnerEmail } from "@/server/billing/account";
import { ENGINE_META } from "@/config/engines";
import type { OrgRole } from "@/lib/team/invites";

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default async function SettingsPage(props: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { orgId } = await props.params;
  const { error } = await props.searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: org } = await supabase.from("orgs").select("id, name, slug, plan, created_at, billing_account_id").eq("id", orgId).single();
  if (!org) notFound();

  const [workspaces, lastProject, { data: brands }, { data: membership }, { data: account }] = await Promise.all([
    getUserWorkspaces(supabase, user?.id),
    getLastViewedProject(supabase, orgId),
    supabase.from("projects").select("id, brand_name, domain, country").eq("org_id", orgId).order("brand_name"),
    user ? supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).single() : Promise.resolve({ data: null }),
    supabase.from("billing_accounts").select("owner_id, plan, paid_through, trial_ends_at").eq("id", org.billing_account_id).maybeSingle(),
  ]);

  const role = (membership?.role as OrgRole | undefined) ?? null;
  const canManage = role === "owner" || role === "admin";
  // Viewers are verified members here (RLS returned the org and their membership row).
  const team = membership && user ? await loadTeam(orgId, canManage) : { members: [], invites: [] };
  const branding = await loadBranding(supabase, orgId);
  // Explicit columns: the key hash is not readable by signed-in users (0073).
  const { data: apiKeyRows } = await supabase
    .from("api_keys")
    .select("id, name, prefix, created_at, last_used_at, revoked_at")
    .eq("org_id", orgId)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });

  // The plan belongs to the person who pays for this workspace (0076).
  const paysYourself = Boolean(user && account?.owner_id === user.id);
  const payerEmail = paysYourself ? user?.email ?? null : org.billing_account_id ? await accountOwnerEmail(createServiceClient(), org.billing_account_id as string) : null;
  const isTrial = org.plan === "trial";
  const planName = isTrial ? "Free trial" : `${org.plan.charAt(0).toUpperCase()}${org.plan.slice(1)}`;

  const sections = [
    { id: "general", label: "General", icon: Building2 },
    { id: "plan", label: "Plan", icon: CreditCard },
    ...(membership && user ? [{ id: "team", label: "Team", icon: Users }] : []),
    { id: "branding", label: "Report branding", icon: Palette },
    { id: "api", label: "API access", icon: KeyRound },
    ...(brands && brands.length > 0 ? [{ id: "brands", label: "Brands", icon: Tag, danger: true }] : []),
    { id: "data", label: "Your data", icon: Database, danger: true },
  ];

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={lastProject?.id}
      breadcrumbs={
        lastProject
          ? [{ label: lastProject.brand_name, href: `/orgs/${orgId}/projects/${lastProject.id}` }, { label: "Workspace settings" }]
          : [{ label: "Settings" }]
      }
      userEmail={user?.email ?? ""}
    >
      <div className="mx-auto max-w-6xl pb-16">
        {/* Hero */}
        <section className="relative isolate overflow-hidden rounded-[28px] border border-line bg-paper px-6 py-7 shadow-[0_40px_80px_-56px_rgba(23,26,31,0.45)] sm:px-9 sm:py-8">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-20 opacity-[0.13] blur-[70px]"
            style={{
              backgroundImage: `radial-gradient(45% 60% at 8% 0%, ${ENGINE_META.gemini.colorVar}, transparent 60%), radial-gradient(40% 55% at 92% 0%, ${ENGINE_META.chatgpt.colorVar}, transparent 60%)`,
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--color-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-line)_1px,transparent_1px)] bg-[size:48px_48px] opacity-50 [mask-image:radial-gradient(ellipse_80%_80%_at_20%_0%,black,transparent)]"
          />
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <EntityAvatar name={org.name} size="xl" className="!h-14 !w-14 !text-[20px] shadow-[0_12px_30px_-12px_rgba(23,26,31,0.5)]" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-text-faint uppercase">Workspace settings</p>
                <h1 className="font-display truncate text-[26px] leading-tight font-bold tracking-[-0.04em] text-text sm:text-[30px]">{org.name}</h1>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ring-1 ring-inset ${isTrial ? "bg-amber-wash text-amber ring-amber/25" : "bg-text text-paper ring-text"}`}>
                    <Sparkles className="h-3 w-3" />{planName}
                  </span>
                  {role && <span className="inline-flex items-center rounded-full bg-paper px-2.5 py-1 text-[11.5px] font-medium text-text capitalize ring-1 ring-line ring-inset">You&apos;re {role === "admin" ? "an" : "the"} {role}</span>}
                </div>
              </div>
            </div>
            <dl className="grid shrink-0 grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-paper/80 backdrop-blur">
              {[
                { label: "Brands", value: brands?.length ?? 0 },
                { label: "Members", value: team.members.length },
                { label: "API keys", value: apiKeyRows?.length ?? 0 },
              ].map((s) => (
                <div key={s.label} className="px-5 py-3.5 text-center">
                  <dt className="text-[11px] text-text-muted">{s.label}</dt>
                  <dd className="mt-0.5 text-[20px] font-bold tracking-tight text-text tabular-nums">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {error && (
          <div className="mt-6">
            <ErrorBanner message={error} />
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-[210px_minmax(0,1fr)]">
          <SettingsNav items={sections} label="Workspace settings sections" />

          <div className="min-w-0 space-y-6">
            <SettingsSection id="general" title="General" description="The basics of this workspace.">
              <div className="divide-y divide-line">
                <SettingsRow label="Workspace name" hint="Shown in the switcher and on reports.">
                  <p className="text-[14px] font-medium text-text">{org.name}</p>
                </SettingsRow>
                <SettingsRow label="Workspace ID" hint="Quote this when you contact support.">
                  <code className="rounded-lg bg-canvas px-2 py-1 font-mono text-[12px] text-text-muted ring-1 ring-line">{org.slug}</code>
                </SettingsRow>
                <SettingsRow label="Created">
                  <p className="text-[14px] text-text">{formatDate(org.created_at as string)}</p>
                </SettingsRow>
                <SettingsRow label="Signed in as" hint="Profile, password and sign-in methods live on your account.">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[14px] text-text">{user?.email}</span>
                    <Link href="/account" className="text-[12.5px] font-medium text-text-muted underline-offset-4 hover:text-text hover:underline">Manage account →</Link>
                  </div>
                </SettingsRow>
              </div>
            </SettingsSection>

            <SettingsSection id="plan" title="Plan" description="This workspace uses its owner's plan and shared credit balance.">
              <div className="relative overflow-hidden rounded-2xl bg-[#171A1F] p-6 text-white ring-1 ring-white/10">
                <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-engine-gemini)_45%,transparent),transparent_65%)] opacity-60 blur-2xl" />
                <div className="relative flex flex-wrap items-start justify-between gap-5">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-white/50 uppercase">{paysYourself ? "Your plan" : "Shared plan"}</p>
                    <p className="font-display mt-1.5 text-[26px] leading-none font-bold tracking-[-0.03em]">{planName}</p>
                    <p className="mt-2 text-[12.5px] text-white/60">
                      {paysYourself ? "Paid by you" : `Paid by ${payerEmail ?? "the workspace owner"}`}
                      {!isTrial && account?.paid_through ? ` · covered through ${formatDate(account.paid_through as string)}` : ""}
                      {isTrial && account?.trial_ends_at ? ` · trial ends ${formatDate(account.trial_ends_at as string)}` : ""}
                    </p>
                  </div>
                  {paysYourself && (
                    <div className="flex flex-wrap gap-2">
                      <Link href="/billing#plans" className="inline-flex h-10 items-center rounded-xl border border-white/20 px-4 text-[13px] font-medium text-white transition-colors hover:bg-white/10">
                        {isTrial ? "See plans" : "Change plan"}
                      </Link>
                      <Link href="/billing" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-[13px] font-semibold text-[#171A1F] transition-opacity hover:opacity-90">
                        Billing<ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
                {!paysYourself && <p className="relative mt-4 border-t border-white/10 pt-4 text-[12px] text-white/50">Only the person who pays can change the plan or buy credits.</p>}
              </div>
            </SettingsSection>

            {membership && user && (
              <SettingsSection id="team" title="Team" description="Invite people and choose what they can do.">
                <TeamCard orgId={orgId} viewerId={user.id} viewerRole={membership.role as OrgRole} paid={!isTrial} members={team.members} invites={team.invites} />
              </SettingsSection>
            )}

            <SettingsSection id="branding" title="Report branding" description="Your agency's name, logo and colour on reports and client links.">
              <BrandingCard orgId={orgId} initial={branding} canManage={canManage} paid={reportsAllowed(org.plan)} />
            </SettingsSection>

            <SettingsSection id="api" title="API access" description="Keys for pulling this workspace's data into your own tools.">
              <ApiKeysCard
                orgId={orgId}
                canManage={canManage}
                paid={reportsAllowed(org.plan)}
                apiBase={`${SITE_URL}/api/v1`}
                keys={(apiKeyRows ?? []).map((k) => ({
                  id: k.id as string,
                  name: k.name as string,
                  prefix: k.prefix as string,
                  createdAt: k.created_at as string,
                  lastUsedAt: (k.last_used_at as string | null) ?? null,
                  revokedAt: (k.revoked_at as string | null) ?? null,
                }))}
              />
            </SettingsSection>

            {brands && brands.length > 0 && (
              <SettingsSection
                id="brands"
                title="Delete a brand"
                description="Removes the brand and everything tracked under it: competitors, prompts and check history."
                tone="danger"
                action={<Trash2 className="h-4 w-4 text-red/70" />}
              >
                <BrandDangerZone orgId={orgId} brands={brands} canManage={canManage} />
              </SettingsSection>
            )}

            <SettingsSection id="data" title="Your data" description="Export this workspace, or delete your account." tone="danger">
              <DataPrivacyCard orgId={orgId} canExport={canManage} email={user?.email ?? ""} />
            </SettingsSection>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
