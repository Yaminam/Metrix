// TEMPORARY design preview (development only): renders the branded email template with sample content
// so it can be screenshotted without sending mail, and regenerates the Supabase auth templates in
// docs/email-templates (?template=confirm-signup etc.). 404 outside development.
import { renderEmail, type BrandedEmail } from "@/server/email/template";
import { SITE_URL } from "@/config/site";

// Supabase fills {{ .ConfirmationURL }} when it sends; the copy matches docs/email-templates/README.md.
const AUTH_TEMPLATES: Record<string, BrandedEmail> = {
  "confirm-signup": {
    heading: "Confirm your email",
    paragraphs: ["Thanks for signing up for Metrix. Confirm your email address to activate your account."],
    cta: { label: "Confirm email", href: "{{ .ConfirmationURL }}" },
    footnote: "If you did not create this account, you can ignore this email.",
  },
  "reset-password": {
    heading: "Reset your password",
    paragraphs: ["We received a request to reset your Metrix password. This link works once and expires soon."],
    cta: { label: "Reset password", href: "{{ .ConfirmationURL }}" },
    footnote: "If you did not ask for this, ignore this email. Your password stays the same.",
  },
  "magic-link": {
    heading: "Your sign-in link",
    paragraphs: ["Use the button below to sign in to Metrix."],
    cta: { label: "Sign in", href: "{{ .ConfirmationURL }}" },
    footnote: "If you did not request this, ignore this email.",
  },
  "change-email": {
    heading: "Confirm your new email",
    paragraphs: ["Confirm this address to finish changing the email on your Metrix account."],
    cta: { label: "Confirm new email", href: "{{ .ConfirmationURL }}" },
    footnote: "If you did not request this change, contact us right away.",
  },
};

export function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") return new Response("Not found", { status: 404 });
  const template = new URL(request.url).searchParams.get("template");
  if (template && AUTH_TEMPLATES[template]) {
    return new Response(renderEmail(AUTH_TEMPLATES[template]).html, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  const { html } = renderEmail(
    {
      preheader: "Here is how to get your first visibility score in a few minutes.",
      heading: "Welcome to Metrix",
      paragraphs: [
        "Thanks for signing up. Metrix shows how AI assistants like ChatGPT, Gemini, Claude, Perplexity and Grok talk about your brand, and what to do about it.",
        "To get your first result: add your brand, choose the questions your customers ask, pick an engine, and run your first check.",
      ],
      facts: [
        { label: "Brand", value: "Northwind Running" },
        { label: "Trial", value: "7 days · 20 credits" },
      ],
      cta: { label: "Set up your brand", href: `${SITE_URL}/dashboard` },
      cards: [
        { title: "Add your brand", text: "Tell us your brand, category and market, and add the competitors you want to be compared with.", cta: { label: "Add brand", href: `${SITE_URL}/dashboard` } },
        { title: "Choose your questions", text: "Pick the prompts your customers really ask, or write your own. Your free trial includes 5." },
        { title: "Run your first check", text: "See whether ChatGPT mentions you, in what position, and with what sentiment." },
      ],
      footnote: "If you need to confirm your email address first, use the confirmation email we sent separately.",
    },
    { logoSrc: "/email/logo.png" },
  );
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
