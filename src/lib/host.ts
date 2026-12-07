/** Lower-cases and strips protocol, "www." and any path from a URL or host. Safe on server and client. */
export function hostOf(value: string | null | undefined) {
  if (!value) return null;
  const host = value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0];
  return host || null;
}
