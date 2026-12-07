"use server";

import { redirect } from "next/navigation";
import { acceptInviteByToken } from "@/app/(workspace)/orgs/[orgId]/settings/team-actions";
import { INVITE_ERROR_COPY, looksLikeInviteToken } from "@/lib/team/invites";

// Form action behind the Accept button. On failure it goes back to the invite page
// with a known error CODE (never free text), which the page maps to fixed copy.
export async function acceptInviteAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!looksLikeInviteToken(token)) redirect("/dashboard");
  const res = await acceptInviteByToken(token);
  if (res.ok) redirect(`/orgs/${res.orgId}`);
  const code = Object.entries(INVITE_ERROR_COPY).find(([, copy]) => copy === res.error)?.[0] ?? "invite_invalid";
  redirect(`/invite/${token}?e=${code}`);
}
