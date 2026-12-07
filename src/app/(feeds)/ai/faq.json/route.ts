import { SITE_NAME, SITE_URL } from "@/config/site";
import { LANDING_FAQ } from "@/content/landing-faq";
import { getSiteContentMany } from "@/server/site-content/service";

// The homepage questions and answers as JSON, read from the same place the homepage reads them (the admin
// panel can override the defaults). Same status as /ai/summary.json: a cheap extra, not a ranking lever.
export const dynamic = "force-dynamic";

export async function GET() {
  let items: { q: string; a: string }[] = LANDING_FAQ;
  try {
    const content = await getSiteContentMany(["faq_json"]);
    if (content.faq_json) items = JSON.parse(content.faq_json);
  } catch {
    items = LANDING_FAQ;
  }
  return Response.json(
    { name: `${SITE_NAME} FAQ`, url: `${SITE_URL}/#faq`, items: items.map((f) => ({ question: f.q, answer: f.a })) },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}
