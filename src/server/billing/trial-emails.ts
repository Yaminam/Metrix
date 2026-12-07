import { createServiceClient } from "@/server/supabase/service";
import { emailConfigured, sendBranded } from "@/server/email/send";
import { accountOwnerEmails } from "@/server/email/messages";
import { SITE_URL } from "@/config/site";

const DAY = 86_400_000;

/**
 * Two emails per trial account, each sent once: three days before it ends, and when it has ended.
 * The trial belongs to the person's billing account (0076), not to a workspace. Marks the account
 * only after a successful send, so a failed send is retried by the next daily run.
 */
export async function sendTrialEmails() {
  if (!emailConfigured()) return { ending: 0, expired: 0, skipped: true as const };
  const supabase = createServiceClient();
  const now = Date.now();
  const { data: accounts } = await supabase
    .from("billing_accounts")
    .select("id, trial_ends_at, trial_email_stage")
    .eq("plan", "trial")
    .not("owner_id", "is", null)
    .not("trial_ends_at", "is", null)
    .lte("trial_ends_at", new Date(now + 3 * DAY).toISOString())
    .limit(200);

  let ending = 0;
  let expired = 0;
  for (const a of accounts ?? []) {
    const ends = new Date(a.trial_ends_at as string).getTime();
    const isExpired = ends <= now;
    const stage = isExpired ? "expired" : "ending";
    if (a.trial_email_stage === stage || (a.trial_email_stage === "expired" && stage === "ending")) continue;
    // Skip accounts whose trial ended long ago (backlog from before this existed).
    if (isExpired && now - ends > 7 * DAY) {
      await supabase.from("billing_accounts").update({ trial_email_stage: "expired" }).eq("id", a.id);
      continue;
    }
    const to = await accountOwnerEmails(a.id as string);
    if (to.length === 0) continue;
    const daysLeft = Math.max(1, Math.ceil((ends - now) / DAY));
    const res = await sendBranded({
      to,
      subject: isExpired ? "Your Metrix trial has ended" : `Your trial ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
      heading: isExpired ? "Your free trial has ended" : `Your trial ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
      paragraphs: isExpired
        ? ["Your free trial has ended. Your data is kept, and you can keep using your workspace within free limits. Pick a plan to get more brands, prompts and engines across all your workspaces."]
        : ["Your free trial ends soon. Choose a plan to keep more brands, prompts and engines and avoid interruption. One plan covers all your workspaces."],
      cta: { label: "See plans", href: `${SITE_URL}/billing` },
      footnote: "Need help choosing? Reply through the contact form on our website.",
    });
    if (res.ok) {
      await supabase.from("billing_accounts").update({ trial_email_stage: stage }).eq("id", a.id);
      if (isExpired) expired++;
      else ending++;
    }
  }
  return { ending, expired, skipped: false as const };
}
