// Access-log line parsers. Pure and tolerant: a line that cannot be understood returns
// null and is only counted. Only four fields are ever kept: time, path, status and
// user-agent. IP addresses, referrers, hosts and query strings are never read into the
// result.

export const MAX_LINE_BYTES = 4096;
export const MAX_PATH_LENGTH = 300;
/** Log timestamps outside these years are treated as garbage (also keeps every day valid for Postgres). */
export const MIN_LOG_YEAR = 2000;
export const MAX_LOG_YEAR = 2100;

export type LogFormat = "combined" | "cloudflare" | "json" | "csv";

export type LogHit = {
  /** Unix ms, UTC. */
  time: number;
  path: string;
  status: number;
  userAgent: string;
};

const MONTHS: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

/** "10/Oct/2026:13:55:36 +0530" (nginx/Apache) to unix ms. */
export function parseClfTime(raw: string): number | null {
  const m = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2})(?: ([+-])(\d{2})(\d{2}))?$/.exec(raw.trim());
  if (!m) return null;
  const month = MONTHS[m[2]];
  if (month === undefined) return null;
  const year = Number(m[3]);
  // Date.UTC maps years 0 to 99 to 1900 to 1999, and far-future years would move the summary window.
  if (year < MIN_LOG_YEAR || year > MAX_LOG_YEAR) return null;
  let ms = Date.UTC(year, month, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]));
  if (m[7]) ms -= (m[7] === "-" ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9])) * 60000;
  return Number.isFinite(ms) ? ms : null;
}

/** Accepts ISO strings, unix seconds, ms, ns (Cloudflare EdgeStartTimestamp may be any of these). */
export function parseTimestamp(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return normaliseEpoch(v);
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s) return null;
  if (/^\d{9,19}(\.\d+)?$/.test(s)) return normaliseEpoch(Number(s));
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return null;
  const y = new Date(ms).getUTCFullYear();
  return y >= MIN_LOG_YEAR && y <= MAX_LOG_YEAR ? ms : null;
}

function normaliseEpoch(n: number): number | null {
  let ms = n;
  if (n > 1e17) ms = n / 1e6; // nanoseconds
  else if (n > 1e14) ms = n / 1e3; // microseconds
  else if (n < 1e11) ms = n * 1000; // seconds
  const year = new Date(ms).getUTCFullYear();
  return year >= MIN_LOG_YEAR && year <= MAX_LOG_YEAR ? Math.round(ms) : null;
}

/**
 * A request target to a bare path: no scheme or host, no query string, no fragment, no
 * control characters, at most 300 characters. Returns null when nothing usable is left.
 */
export function cleanPath(raw: string): string | null {
  let p = raw.trim();
  if (!p) return null;
  p = p.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, ""); // drop scheme://host
  const cut = p.search(/[?#]/);
  if (cut >= 0) p = p.slice(0, cut);
  p = p.replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
  if (!p) p = "/";
  if (!p.startsWith("/")) return null;
  try {
    p = decodeURI(p);
  } catch {
    /* keep it as sent */
  }
  p = p.replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
  if (p.length > MAX_PATH_LENGTH) p = p.slice(0, MAX_PATH_LENGTH);
  // Collapse duplicate slashes and drop a trailing slash (except the root) so /a and /a/ count together.
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "") || "/";
  return redactSegments(p);
}

const EMAIL_SEGMENT = /^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/;
const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_SEGMENT = /^[0-9a-f]{24,}$/i;
const TOKEN_SEGMENT = /^[A-Za-z0-9_-]{24,}$/;

/** True for path segments that look like an identifier or secret rather than a page name. */
export function looksLikeIdentifier(segment: string): boolean {
  if (EMAIL_SEGMENT.test(segment) || UUID_SEGMENT.test(segment) || HEX_SEGMENT.test(segment)) return true;
  if (TOKEN_SEGMENT.test(segment)) {
    // A long slug is words joined by hyphens; a token is one unbroken run with digits or mixed case.
    const hyphens = (segment.match(/-/g) ?? []).length;
    const digits = (segment.match(/[0-9]/g) ?? []).length;
    const mixedCase = /[a-z]/.test(segment) && /[A-Z]/.test(segment);
    return hyphens <= 1 && (digits >= 4 || (mixedCase && digits >= 1));
  }
  return false;
}

/**
 * Query strings are already gone; this also blanks identifiers that sit inside the path itself:
 * emails, UUIDs, long hex or base64 tokens, and session ids in ";jsessionid=..." path parameters.
 */
export function redactSegments(path: string): string {
  if (path === "/") return path;
  const out = path.split("/").map((seg) => {
    if (!seg) return seg;
    const semi = seg.indexOf(";");
    const base = semi >= 0 ? seg.slice(0, semi) : seg; // drop path parameters (;jsessionid=..., ;sid=...)
    return looksLikeIdentifier(base) ? ":redacted" : base;
  });
  return out.join("/") || "/";
}

/** nginx writes quotes and control bytes as \xNN, Apache as backslash-quote and doubled backslashes; undo both before reading fields. */
export function unescapeLog(s: string): string {
  return s.replace(/\\x([0-9A-Fa-f]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, "$1");
}

/** nginx / Apache "combined" (and "common", which just has no user-agent field). */
const CLF = /^\S+ \S+ \S+ \[([^\]]+)\] "((?:[^"\\]|\\.)*)" (\d{3}) (?:\d+|-)(?: "(?:[^"\\]|\\.)*" "((?:[^"\\]|\\.)*)")?/;

export function parseCombinedLine(line: string): LogHit | null {
  const m = CLF.exec(line);
  if (!m) return null;
  const time = parseClfTime(m[1]);
  if (time === null) return null;
  const req = unescapeLog(m[2]).split(" ");
  const target = req.length >= 2 ? req[1] : req[0];
  const path = cleanPath(target ?? "");
  if (!path) return null;
  const userAgent = unescapeLog(m[4] ?? "");
  return { time, path, status: Number(m[3]), userAgent };
}

const KEYS = {
  path: ["ClientRequestPath", "clientrequestpath", "ClientRequestURI", "path", "uri", "url", "request_uri", "requestUri", "request_path", "cs-uri-stem", "RequestPath"],
  ua: ["ClientRequestUserAgent", "clientrequestuseragent", "userAgent", "user_agent", "useragent", "ua", "http_user_agent", "cs(User-Agent)", "UserAgent"],
  status: ["EdgeResponseStatus", "edgeresponsestatus", "statusCode", "status_code", "status", "response_status", "sc-status", "OriginResponseStatus"],
  time: ["EdgeStartTimestamp", "edgestarttimestamp", "timestamp", "time", "@timestamp", "date", "datetime", "TimeGenerated", "time_local"],
};

function pick(obj: Record<string, unknown>, names: string[]): unknown {
  for (const n of names) if (n in obj) return obj[n];
  const lower = new Map(Object.keys(obj).map((k) => [k.toLowerCase(), k]));
  for (const n of names) {
    const k = lower.get(n.toLowerCase());
    if (k !== undefined) return obj[k];
  }
  return undefined;
}

function fromRecord(obj: Record<string, unknown>): LogHit | null {
  const pathRaw = pick(obj, KEYS.path);
  let uaRaw = pick(obj, KEYS.ua);
  if (Array.isArray(uaRaw)) uaRaw = uaRaw.find((x) => typeof x === "string"); // Vercel drains send userAgent as an array
  const statusRaw = pick(obj, KEYS.status);
  const timeRaw = pick(obj, KEYS.time);
  if (typeof pathRaw !== "string" || typeof uaRaw !== "string") return null;
  const path = cleanPath(pathRaw);
  const status = Number(statusRaw);
  if (!path || !Number.isInteger(status) || status < 100 || status > 599) return null;
  let time = parseTimestamp(timeRaw);
  if (time === null && typeof timeRaw === "string") time = parseClfTime(timeRaw);
  if (time === null) return null;
  return { time, path, status, userAgent: uaRaw };
}

/** Cloudflare Logpush, Vercel log drains and most other JSON-lines logs. */
export function parseJsonLine(line: string): LogHit | null {
  if (line[0] !== "{") return null;
  let obj: unknown;
  try {
    obj = JSON.parse(line);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;
  // Some drains nest the request one level down: `request` (generic) or `proxy` (Vercel log drains).
  const asObj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
  // In a Vercel drain the top level describes the log entry and `proxy` describes the request, so proxy wins.
  const nested = { ...asObj(rec.request), ...rec, ...asObj(rec.proxy) };
  return fromRecord(nested);
}

/** Split one CSV line (quotes and doubled quotes supported), no multi-line fields. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

export type CsvHeader = { path: number; ua: number; status: number; time: number };

/** A CSV header row that names the four fields we need, or null. */
export function parseCsvHeader(line: string): CsvHeader | null {
  const cols = splitCsvLine(line).map((c) => c.trim().toLowerCase());
  const find = (names: string[]) => {
    const set = new Set(names.map((n) => n.toLowerCase()));
    return cols.findIndex((c) => set.has(c));
  };
  const header = { path: find(KEYS.path), ua: find(KEYS.ua), status: find(KEYS.status), time: find(KEYS.time) };
  return header.path >= 0 && header.ua >= 0 && header.status >= 0 && header.time >= 0 ? header : null;
}

export function parseCsvLine(line: string, header: CsvHeader): LogHit | null {
  const cols = splitCsvLine(line);
  const rec: Record<string, unknown> = {
    path: cols[header.path],
    ua: cols[header.ua],
    status: cols[header.status],
    time: cols[header.time],
  };
  return fromRecord({ ...rec });
}

/**
 * Stateful line parser: detects the format from the first lines and sticks with it, but
 * still accepts a JSON line inside a text log (mixed exports).
 */
export class LineParser {
  format: LogFormat | null = null;
  private csvHeader: CsvHeader | null = null;
  private sawJson = false;
  private sawText = false;

  get detectedFormat(): "combined" | "cloudflare" | "json" | "csv" | "mixed" | "unknown" {
    if (this.sawJson && this.sawText) return "mixed";
    if (this.format === "json") return this.jsonLooksCloudflare ? "cloudflare" : "json";
    return this.format ?? "unknown";
  }

  private jsonLooksCloudflare = false;

  parse(line: string): LogHit | null {
    const trimmed = line.trim();
    if (!trimmed) return null;
    if (trimmed[0] === "{") {
      const hit = parseJsonLine(trimmed);
      if (hit) {
        this.sawJson = true;
        this.format ??= "json";
        if (!this.jsonLooksCloudflare && trimmed.includes('"ClientRequestUserAgent"')) this.jsonLooksCloudflare = true;
      }
      return hit;
    }
    if (this.format === "csv" || (this.format === null && !this.csvHeader && parseCsvHeader(trimmed))) {
      if (!this.csvHeader) {
        this.csvHeader = parseCsvHeader(trimmed);
        if (this.csvHeader) this.format = "csv";
        return null;
      }
      const hit = parseCsvLine(trimmed, this.csvHeader);
      if (hit) this.sawText = true;
      return hit;
    }
    const hit = parseCombinedLine(trimmed);
    if (hit) {
      this.sawText = true;
      this.format ??= "combined";
    }
    return hit;
  }
}
