import type { SupabaseClient } from "@supabase/supabase-js";
import { reportsAllowed } from "./plan-gate";

/** How a workspace's reports look to its clients (white-label). Absent = MentionIndex branding. */
export type ReportBranding = {
  displayName: string | null;
  logoUrl: string | null;
  accentColor: string | null;
  hidePlatformBranding: boolean;
};

export const NO_BRANDING: ReportBranding = { displayName: null, logoUrl: null, accentColor: null, hidePlatformBranding: false };

export type BrandingInput = { displayName?: unknown; logoUrl?: unknown; accentColor?: unknown; hidePlatformBranding?: unknown };

/** Validates what the settings form sent. Returns the cleaned value or a user-facing error. */
export function cleanBranding(input: BrandingInput): { ok: true; value: ReportBranding } | { ok: false; error: string } {
  const displayName = String(input.displayName ?? "").replace(/\s+/g, " ").trim();
  if (displayName.length > 80) return { ok: false, error: "Keep the name under 80 characters." };

  const logoUrl = String(input.logoUrl ?? "").trim();
  if (logoUrl) {
    let url: URL;
    try {
      url = new URL(logoUrl);
    } catch {
      return { ok: false, error: "Enter the logo as a full https:// link to an image." };
    }
    if (url.protocol !== "https:" || logoUrl.length > 500) return { ok: false, error: "Enter the logo as a full https:// link to an image." };
  }

  const accentColor = String(input.accentColor ?? "").trim();
  if (accentColor && !/^#[0-9a-fA-F]{6}$/.test(accentColor)) return { ok: false, error: "Enter the colour as a hex code like #1F6FEB." };

  const hide = input.hidePlatformBranding === true || input.hidePlatformBranding === "on" || input.hidePlatformBranding === "true";
  // Hiding our name leaves the report unbranded unless the agency puts its own name on it.
  if (hide && !displayName) return { ok: false, error: "Add your name before hiding MentionIndex branding." };

  return {
    ok: true,
    value: { displayName: displayName || null, logoUrl: logoUrl || null, accentColor: accentColor ? accentColor.toLowerCase() : null, hidePlatformBranding: hide },
  };
}

/**
 * The workspace's white-label branding, or NO_BRANDING. White-label is a paid feature: a workspace that
 * downgraded keeps its saved row, but reports (public links included) show MentionIndex branding again until
 * it is on a paid plan.
 */
export async function loadBranding(db: SupabaseClient, orgId: string): Promise<ReportBranding> {
  const [{ data }, { data: org }] = await Promise.all([
    db.from("org_branding").select("display_name, logo_url, accent_color, hide_platform_branding").eq("org_id", orgId).maybeSingle(),
    db.from("orgs").select("plan").eq("id", orgId).maybeSingle(),
  ]);
  if (!data || !reportsAllowed(org?.plan as string | null | undefined)) return NO_BRANDING;
  return {
    displayName: (data.display_name as string | null) ?? null,
    logoUrl: (data.logo_url as string | null) ?? null,
    accentColor: (data.accent_color as string | null) ?? null,
    hidePlatformBranding: Boolean(data.hide_platform_branding),
  };
}
