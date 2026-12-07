import { SITE_URL } from "@/config/site";

// IndexNow (shared by Bing, Yandex and other participants - not Google,
// which has no public ping API and relies on Search Console/sitemap crawl
// instead) lets a site push "this URL changed" instead of waiting to be
// recrawled. No-ops without a key or on localhost, so this is safe to call
// unconditionally from anywhere content gets published - it only does
// anything once a real key is set and the site is actually live.
export async function pingIndexNow(urls: string[]) {
  const key = process.env.INDEXNOW_KEY?.trim();
  if (!key || urls.length === 0) return;
  if (SITE_URL.includes("localhost")) return;

  try {
    const host = new URL(SITE_URL).host;
    await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key, keyLocation: `${SITE_URL}/indexnow-key.txt`, urlList: urls }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Best-effort - a failed ping just means slower discovery, never a
    // reason to fail the publish action that triggered it.
  }
}
