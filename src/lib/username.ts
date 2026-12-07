// Usernames live in Supabase user_metadata under their own key. Google (and
// other OAuth providers) re-sync full_name / name / avatar_url on every
// sign-in, so a user's chosen name has to sit outside those keys to stick.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;
export const USERNAME_PATTERN = /^[a-zA-Z0-9._-]+$/;

export function validateUsername(raw: string): string | null {
  const value = raw.trim();
  if (value.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`;
  if (value.length > USERNAME_MAX) return `Keep it to ${USERNAME_MAX} characters or fewer.`;
  if (!USERNAME_PATTERN.test(value)) return "Use only letters, numbers, dots, underscores and hyphens.";
  if (/^[._-]|[._-]$/.test(value)) return "Start and end with a letter or number.";
  return null;
}

/** "Abrar Navalur" / "abrar.navalur@x.com" -> "abrar.navalur" */
export function suggestUsername(name: string | undefined, email: string): string {
  const source = (name && name.trim()) || email.split("@")[0] || "";
  const slug = source
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, ".")
    .replace(/[._-]{2,}/g, ".")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, USERNAME_MAX)
    .replace(/[._-]+$/g, "");
  return slug.length >= USERNAME_MIN ? slug : "";
}

/** The provider's display name (Google full_name / name), if any. */
export function accountName(meta: Record<string, unknown> | null | undefined): string | null {
  const value = meta?.full_name ?? meta?.name;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** The saved username, if the user picked one. */
export function usernameOf(meta: Record<string, unknown> | null | undefined): string | null {
  const value = meta?.username;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
