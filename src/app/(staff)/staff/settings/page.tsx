import { PageHeader, Panel, StatusPill } from "@/features/staff/components/ui";
import { TestButton } from "./test-button";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Settings - Staff",
  robots: { index: false, follow: false },
};

function Row({ id, name, configured, note }: { id: string; name: string; configured: boolean; note?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-text">{name}</p>
        {note && <p className="mt-0.5 text-[12px] text-text-faint">{note}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <StatusPill tone={configured ? "green" : "gray"}>{configured ? "Configured" : "Not configured"}</StatusPill>
        {id !== "stripe" && <TestButton id={id} disabled={!configured && id !== "cron"} />}
      </div>
    </div>
  );
}

export default async function StaffSettingsPage() {
  await requireStaffPage();
  // Presence checks only - never the values themselves. This page must
  // never become a place a secret can leak.
  const has = (key: string) => Boolean(process.env[key]);

  const groups: { title: string; subtitle: string; rows: { id: string; name: string; configured: boolean; note?: string }[] }[] = [
    {
      title: "Core",
      subtitle: "Database, auth and storage",
      rows: [
        { id: "supabase", name: "Supabase", configured: has("NEXT_PUBLIC_SUPABASE_URL") && has("SUPABASE_SERVICE_ROLE_KEY"), note: "Database, auth, storage" },
        { id: "cron", name: "Cron scheduler", configured: has("CRON_SECRET"), note: "Daily job secret. Run history is on the Operations page" },
      ],
    },
    {
      title: "AI engines",
      subtitle: "Provider keys used to run visibility checks",
      rows: [
        { id: "openai", name: "OpenAI (ChatGPT)", configured: has("OPENAI_API_KEY") },
        { id: "gemini", name: "Google (Gemini)", configured: has("GOOGLE_API_KEY"), note: "Also used for onboarding brand drafts" },
        { id: "anthropic", name: "Anthropic (Claude)", configured: has("ANTHROPIC_API_KEY"), note: "Also used for query fan-out generation" },
        { id: "perplexity", name: "Perplexity", configured: has("PERPLEXITY_API_KEY") },
        { id: "xai", name: "xAI (Grok)", configured: has("XAI_API_KEY") },
      ],
    },
    {
      title: "Analytics and monitoring",
      subtitle: "Measurement and error visibility",
      rows: [
        { id: "ga4", name: "Google Analytics (GA4)", configured: has("NEXT_PUBLIC_GA_MEASUREMENT_ID") },
        { id: "clarity", name: "Microsoft Clarity", configured: has("NEXT_PUBLIC_CLARITY_PROJECT_ID"), note: "Public marketing pages only, after consent" },
        { id: "sentry", name: "Error tracking (Sentry)", configured: has("NEXT_PUBLIC_SENTRY_DSN") },
      ],
    },
    {
      title: "Messaging, search and payments",
      subtitle: "Outbound email, re-crawl pings and billing",
      rows: [
        { id: "resend", name: "Email (Resend)", configured: has("RESEND_API_KEY"), note: "Reminders + contact notifications. Sender must be on a verified Resend domain" },
        { id: "indexnow", name: "IndexNow (search re-crawl ping)", configured: has("INDEXNOW_KEY"), note: "Bing/Yandex only. Google has no public ping API. Fires on blog publish once the site's live" },
        { id: "stripe", name: "Stripe", configured: has("STRIPE_SECRET_KEY"), note: "Billing is manual for now, so there is nothing to test" },
      ],
    },
  ];
  const all = groups.flatMap((g) => g.rows);
  const done = all.filter((r) => r.configured).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings"
        description="What's configured, not the secrets themselves."
        meta={<StatusPill tone={done === all.length ? "green" : "amber"}>{`${done} of ${all.length} configured`}</StatusPill>}
      />
      <div className="grid gap-4 xl:grid-cols-2">
        {groups.map((g) => (
          <Panel key={g.title} flush title={g.title} subtitle={g.subtitle}>
            <div className="divide-y divide-line">
              {g.rows.map((r) => (
                <Row key={r.id} {...r} />
              ))}
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}
