import { SITE_URL, SITE_NAME } from "./site";
import { LEGAL } from "./legal";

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

const INK = "#111111";
const MUTED = "#5d5d5d";
const LINE = "#e3e3e3";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const pill = (label: string, href: string, small = false) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td style="background:${INK};border-radius:999px"><a href="${esc(href)}" style="display:inline-block;padding:${small ? "9px 18px" : "14px 26px"};font-size:${small ? 14 : 16}px;font-weight:500;color:#ffffff;text-decoration:none">${esc(label)}</a></td></tr></table>`;

/**
 * One branded template for every email we send: white canvas, centred
 * wordmark, big bold heading, black pill buttons, rounded feature cards and a
 * grey footer panel. Table layout and inline styles only, since email clients
 * ignore stylesheets and modern CSS.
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
<td width="84" valign="top" style="padding:18px 0 18px 18px"><div style="width:64px;height:64px;line-height:64px;text-align:center;border-radius:14px;background:${["#eef0ff", "#e8f7ef", "#fff3e6"][i % 3]};font-size:24px;font-weight:700;color:${INK}">${i + 1}</div></td>
<td valign="top" style="padding:18px 18px 18px 16px"><p style="margin:0 0 6px;font-size:17px;font-weight:700;color:${INK}">${esc(c.title)}</p><p style="margin:0 0 ${c.cta ? 12 : 0}px;font-size:14px;line-height:1.5;color:${INK}">${esc(c.text)}</p>${c.cta ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${INK};border-radius:999px"><a href="${esc(c.cta.href)}" style="display:inline-block;padding:9px 18px;font-size:14px;font-weight:500;color:#ffffff;text-decoration:none">${esc(c.cta.label)}</a></td></tr></table>` : ""}</td></tr></table>`,
    )
    .join("");
  const foot = e.footnote ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.55;color:${MUTED};text-align:center">${esc(e.footnote)}</p>` : "";
  const link = (path: string, label: string) => `<a href="${SITE_URL}${path}" style="color:${MUTED};text-decoration:underline">${label}</a>`;

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(e.heading)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:${FONT}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(e.preheader ?? e.heading)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td align="center" style="padding:0 0 30px"><a href="${SITE_URL}" style="text-decoration:none;color:${INK}"><img src="${logoSrc}" width="44" height="44" alt="${esc(SITE_NAME)}" style="display:block;margin:0 auto 10px;border:0;border-radius:11px"><span style="font-size:18px;font-weight:700;letter-spacing:-0.01em;color:${INK}">${esc(SITE_NAME)}</span></a></td></tr>
<tr><td>
<h1 style="margin:0 0 18px;font-size:30px;line-height:1.2;letter-spacing:-0.02em;font-weight:700;color:${INK};text-align:center">${esc(e.heading)}</h1>
${p}${facts}${cta}${cards}${foot}
</td></tr>
<tr><td style="padding-top:34px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ececec;border-radius:16px"><tr><td style="padding:22px 24px">
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td style="padding-right:10px"><img src="${logoSrc}" width="28" height="28" alt="" style="display:block;border:0;border-radius:7px"></td><td style="font-size:18px;font-weight:700;color:${INK}">${esc(SITE_NAME)}</td></tr></table>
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
