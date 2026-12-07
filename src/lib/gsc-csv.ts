
// Parser for a Search Console "Queries" export (Performance > Export > CSV). This is how
// customers bring their Search Console data in: no Google account is connected. The file
// is untrusted: size and row limits, no formula-leading text stored, malformed rows
// skipped and counted.

export type GscQuery = { query: string; clicks: number; impressions: number; position: number };

export const GSC_MAX_QUERIES = 500;

/** Cleans a raw query string: single-spaced, bounded, no control characters. */
export function cleanQueryText(raw: string): string {
  return raw.normalize("NFKC").replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

export const CSV_MAX_BYTES = 2 * 1024 * 1024;
export const CSV_MAX_ROWS = 5000;

export type CsvParseResult = { ok: true; queries: GscQuery[]; skipped: number } | { ok: false; error: string };

/** Minimal RFC 4180 reader: quoted fields, doubled quotes, CRLF or LF, comma or semicolon. */
export function readCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      if (rows.length > CSV_MAX_ROWS + 1) break;
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function toNumber(raw: string): number {
  // "1,234" or "1.234" thousands, "3.5%" ctr, "12,3" decimal comma: keep the digits and the last separator.
  const s = raw.trim().replace(/%$/, "").replace(/\s/g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
  return Number(s.replace(",", "."));
}

const FORMULA_LEAD = /^[=+\-@\t\r]/;

export function parseQueriesCsv(text: string, byteLength = text.length): CsvParseResult {
  if (byteLength > CSV_MAX_BYTES) return { ok: false, error: "That file is too large. Export the Queries tab only (2 MB or less)." };
  const rows = readCsv(text);
  if (rows.length < 2) return { ok: false, error: "We could not find any rows in that file." };
  if (rows.length - 1 > CSV_MAX_ROWS) return { ok: false, error: `That file has more than ${CSV_MAX_ROWS} rows. Export the top queries only.` };

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const qi = header.findIndex((h) => /quer|search term|top queries|suchanfrage/.test(h));
  const ci = header.findIndex((h) => /^click/.test(h));
  const ii = header.findIndex((h) => /^impression/.test(h));
  const pi = header.findIndex((h) => /^(average )?position|^pos/.test(h));
  if (qi < 0 || ii < 0) return { ok: false, error: "This does not look like a Search Console Queries export. It needs a Queries column and an Impressions column." };

  const merged = new Map<string, GscQuery>();
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const query = cleanQueryText(r[qi] ?? "");
    const impressions = toNumber(r[ii] ?? "");
    const clicks = ci >= 0 ? toNumber(r[ci] ?? "0") : 0;
    const position = pi >= 0 ? toNumber(r[pi] ?? "0") : 0;
    if (!query || FORMULA_LEAD.test(query) || !Number.isFinite(impressions) || impressions < 0 || !Number.isFinite(clicks) || clicks < 0 || !Number.isFinite(position) || position < 0) {
      skipped++;
      continue;
    }
    const key = query.toLowerCase();
    const prev = merged.get(key);
    if (prev) {
      prev.clicks += Math.round(clicks);
      prev.impressions += Math.round(impressions);
    } else merged.set(key, { query, clicks: Math.round(clicks), impressions: Math.round(impressions), position: Math.round(position * 10) / 10 });
  }
  const queries = Array.from(merged.values())
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, GSC_MAX_QUERIES);
  if (queries.length === 0) return { ok: false, error: "No usable rows were found in that file." };
  return { ok: true, queries, skipped };
}
