import { SITE_URL, SITE_NAME } from "@/config/site";
import { LEGAL } from "@/config/legal-entity";

export function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export type BrandedEmail = {
  preheader?: string;
  heading: string;
  paragraphs: string[];
  /** Optional list of "label: value" facts shown in a rounded box. */
  facts?: { label: string; value: string }[];
  cta?: { label: string; href: string };
  /** Optional bordered feature cards under the button (icon tile, title, text, small button). */
  cards?: { title: string; text: string; cta?: { label: string; href: string } }[];
  /** Small print at the end of the body. */
  footnote?: string;
};

// Metrix identity: Ink text, Orange actions, Cloud panels, Slate secondary text.
const INK = "#171A1F";
const ORANGE = "#F05A36";
const ORANGE_TEXT = "#C23F1C";
const ORANGE_WASH = "#FDEEE9";
const MUTED = "#5B6470";
const LINE = "#E3E6EA";
const CLOUD = "#F3F4F6";
// Clients that load web fonts (Apple Mail, iOS) get the brand faces; everything else falls back cleanly.
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DISPLAY = "Manrope,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const pill = (label: string, href: string, small = false) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td style="background:${small ? INK : ORANGE};border-radius:12px"><a href="${esc(href)}" style="display:inline-block;padding:${small ? "9px 16px" : "14px 28px"};font-family:${FONT};font-size:${small ? 14 : 16}px;font-weight:600;color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`;

/**
 * One branded template for every email we send: white card on a Cloud canvas
 * with an Orange top rule, the Metrix lockup, a Manrope headline, Orange
 * buttons, numbered feature cards and a Cloud footer panel. Table layout and
 * inline styles only, since email clients ignore stylesheets and modern CSS.
 */
export function renderEmail(e: BrandedEmail, opts: { logoSrc?: string } = {}): { html: string; text: string } {
  const logoSrc = opts.logoSrc ?? `${SITE_URL}/email/logo.png`;
  const p = e.paragraphs.map((t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${INK};text-align:center">${esc(t).replace(/\n/g, "<br>")}</p>`).join("");
  const facts = e.facts?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;border:1px solid ${LINE};border-radius:14px">${e.facts
        .map(
          (f, i) =>
            `<tr><td style="padding:11px 16px;font-size:14px;color:${MUTED};width:38%;${i ? `border-top:1px solid ${LINE}` : ""}">${esc(f.label)}</td><td style="padding:11px 16px;font-size:14px;color:${INK};font-weight:600;${i ? `border-top:1px solid ${LINE}` : ""}">${esc(f.value)}</td></tr>`,
        )
        .join("")}</table>`
    : "";
  const cta = e.cta ? `<div style="margin:6px 0 30px">${pill(e.cta.label, e.cta.href)}</div>` : "";
  const cards = (e.cards ?? [])
    .map(
      (c, i) =>
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:1px solid ${LINE};border-radius:16px"><tr>
<td width="72" valign="top" style="padding:18px 0 18px 18px"><div style="width:52px;height:52px;line-height:52px;text-align:center;border-radius:12px;background:${ORANGE_WASH};font-family:${DISPLAY};font-size:22px;font-weight:800;color:${ORANGE_TEXT}">${String(i + 1).padStart(2, "0")}</div></td>
<td valign="top" style="padding:18px 18px 18px 16px"><p style="margin:0 0 6px;font-family:${DISPLAY};font-size:17px;font-weight:700;letter-spacing:-0.01em;color:${INK}">${esc(c.title)}</p><p style="margin:0 0 ${c.cta ? 12 : 0}px;font-size:14px;line-height:1.55;color:${MUTED}">${esc(c.text)}</p>${c.cta ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${INK};border-radius:10px"><a href="${esc(c.cta.href)}" style="display:inline-block;padding:9px 16px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">${esc(c.cta.label)}</a></td></tr></table>` : ""}</td></tr></table>`,
    )
    .join("");
  const foot = e.footnote ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.55;color:${MUTED};text-align:center">${esc(e.footnote)}</p>` : "";
  const link = (path: string, label: string) => `<a href="${SITE_URL}${path}" style="color:${MUTED};text-decoration:underline">${label}</a>`;

  const lockup = (size: number) =>
    `<table role="presentation" cellpadding="0" cellspacing="0"${size > 30 ? ' style="margin:0 auto"' : ""}><tr><td style="padding-right:${Math.round(size / 4)}px"><img src="${logoSrc}" width="${size}" height="${size}" alt="" style="display:block;border:0;border-radius:${Math.round(size / 4)}px"></td><td style="font-family:${DISPLAY};font-size:${Math.round(size * 0.62)}px;font-weight:800;letter-spacing:-0.05em;color:${INK}">${esc(SITE_NAME.toLowerCase())}</td></tr></table>`;

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(e.heading)}</title></head>
<body style="margin:0;padding:0;background:${CLOUD};font-family:${FONT}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(e.preheader ?? e.heading)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CLOUD}"><tr><td align="center" style="padding:32px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:4px 0 24px"><a href="${SITE_URL}" aria-label="${esc(SITE_NAME)}" style="text-decoration:none;color:${INK}">${lockup(36)}</a></td></tr>
<tr><td style="background:#ffffff;border:1px solid ${LINE};border-top:4px solid ${ORANGE};border-radius:18px;padding:36px 32px 32px">
<h1 style="margin:0 0 18px;font-family:${DISPLAY};font-size:30px;line-height:1.18;letter-spacing:-0.03em;font-weight:800;color:${INK};text-align:center">${esc(e.heading)}</h1>
${p}${facts}${cta}${cards}${foot}
</td></tr>
<tr><td style="padding-top:20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:8px 8px 0">
<div style="margin:0 0 12px">${lockup(24)}</div>
<p style="margin:0 0 10px;font-size:13px;font-weight:600;color:${INK}">See how AI sees your brand.</p>
<p style="margin:0;font-size:12px;line-height:1.7;color:${MUTED}">${esc(LEGAL.entity)}${LEGAL.address ? `<br>${esc(LEGAL.address)}` : ""}<br>
${link("/privacy", "Privacy")} &nbsp;·&nbsp; ${link("/terms", "Terms")} &nbsp;·&nbsp; ${link("/contact", "Contact")}<br>
<a href="mailto:${LEGAL.supportEmail}" style="color:${MUTED};text-decoration:underline">${LEGAL.supportEmail}</a><br><br>
${esc(SITE_NAME)} © ${new Date().getFullYear()}</p>
</td></tr></table></td></tr></table></td></tr></table></body></html>`;

  const text = [
    e.heading,
    "",
    ...e.paragraphs,
    ...(e.facts?.length ? ["", ...e.facts.map((f) => `${f.label}: ${f.value}`)] : []),
    ...(e.cta ? ["", `${e.cta.label}: ${e.cta.href}`] : []),
    ...((e.cards ?? []).flatMap((c) => ["", c.title, c.text, ...(c.cta ? [`${c.cta.label}: ${c.cta.href}`] : [])])),
    ...(e.footnote ? ["", e.footnote] : []),
    "",
    `${SITE_NAME} by ${LEGAL.entity}`,
    `${SITE_URL}/privacy  ${SITE_URL}/terms  ${SITE_URL}/contact`,
  ].join("\n");

  return { html, text };
}
