// Outbound fetching for the public readiness checker. Anything a visitor can type
// ends up as a server-side request, so this file is the SSRF boundary:
//   - http/https only, default ports only (80/443), no credentials in the URL
//   - IP literals are refused; hostnames must resolve, and every resolved address
//     must be public. The check runs inside the socket's own `lookup`, so the
//     address that was validated is the address that is connected to (no DNS
//     rebinding gap between "check" and "use").
//   - redirects are followed by hand, at most 3 hops, each hop re-validated
//   - 5s overall deadline, 1.5MB body cap, no cookies, no content-encoding

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

export const FETCH_TIMEOUT_MS = 5000;
export const MAX_BODY_BYTES = 1_500_000;
export const MAX_REDIRECTS = 3;
export const USER_AGENT = "Haylow-Readiness/1.0 (+https://haylow.ai/tools/ai-visibility-checker)";

const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(addr, prefix, "ipv4");
}
for (const [addr, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["::", 96], // IPv4-compatible (deprecated): ::a.b.c.d
  ["::ffff:0:0:0", 96], // SIIT-translated IPv4 (::ffff:0:a.b.c.d)
  ["64:ff9b::", 96], // NAT64
  ["64:ff9b:1::", 48], // local-use NAT64
  ["100::", 64], // discard
  ["2001::", 32], // Teredo
  ["2001:db8::", 32],
  ["2002::", 16], // 6to4
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["fec0::", 10], // site-local
  ["ff00::", 8], // multicast
] as const) {
  blocked.addSubnet(addr, prefix, "ipv6");
}

/** True for anything that is not a routable public address. Unparseable input counts as private. */
export function isPrivateAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return blocked.check(ip, "ipv4");
  if (family === 6) {
    const mapped = ip.toLowerCase().match(/^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/);
    if (mapped) {
      if (mapped[1]) return isPrivateAddress(mapped[1]);
      const hi = parseInt(mapped[2], 16);
      const lo = parseInt(mapped[3], 16);
      return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return blocked.check(ip, "ipv6");
  }
  return true;
}

/**
 * Turns whatever the visitor typed into a bare hostname, or null when it is not
 * something we will fetch. Strips scheme, credentials, path, query and a trailing dot.
 */
export function normalizeDomain(input: string): string | null {
  let raw = input.trim().toLowerCase();
  if (!raw || raw.length > 300) return null;
  raw = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  raw = raw.split(/[/?#]/)[0];
  if (raw.includes("@")) raw = raw.slice(raw.lastIndexOf("@") + 1);
  // A port is allowed only if it is the default one; anything else is refused.
  const portMatch = raw.match(/:(\d+)$/);
  if (portMatch) {
    if (portMatch[1] !== "80" && portMatch[1] !== "443") return null;
    raw = raw.slice(0, -portMatch[0].length);
  }
  raw = raw.replace(/\.$/, "");
  if (!raw || raw.length > 253) return null;
  if (raw.startsWith("[") || raw.includes(":")) return null; // IPv6 literal or stray colon
  let host: string;
  try {
    host = new URL(`https://${raw}`).hostname;
  } catch {
    return null;
  }
  if (net.isIP(host)) return null;
  if (/^\d+$/.test(host.split(".").pop() ?? "")) return null; // all-numeric TLD: an IP in disguise
  if (!host.includes(".")) return null;
  if (host === "localhost" || /\.(localhost|local|internal|lan|home|corp|intranet|test|invalid|example)$/.test(host)) return null;
  if (!/^[a-z0-9.-]+$/.test(host)) return null;
  if (host.split(".").some((label) => !label || label.length > 63 || label.startsWith("-") || label.endsWith("-"))) return null;
  return host;
}

type LookupCb = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

/** Socket-level lookup that refuses to hand back a non-public address. */
function guardedLookup(hostname: string, options: dns.LookupOptions, cb: LookupCb) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return cb(err, "", 0);
    const list = (addresses as dns.LookupAddress[]) ?? [];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) {
      const e: NodeJS.ErrnoException = new Error("blocked address");
      e.code = "EBLOCKED";
      return cb(e, "", 0);
    }
    if (options.all) return cb(null, list);
    return cb(null, list[0].address, list[0].family);
  });
}

export type FetchedPage = {
  ok: boolean;
  status: number;
  finalUrl: string;
  headers: Record<string, string>;
  body: string;
  truncated: boolean;
  ms: number;
  error?: "blocked" | "timeout" | "unreachable" | "redirects";
};

function requestOnce(url: URL, deadline: number): Promise<{ status: number; headers: Record<string, string>; body: string; truncated: boolean }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const remaining = Math.max(deadline - Date.now(), 1);
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.protocol === "https:" ? 443 : 80,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        lookup: guardedLookup as unknown as net.LookupFunction,
        timeout: remaining,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,text/plain,application/xml;q=0.9,*/*;q=0.5",
          "accept-encoding": "identity",
          connection: "close",
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            truncated = true;
            chunks.push(chunk.subarray(0, chunk.length - (size - MAX_BODY_BYTES)));
            res.destroy();
            return;
          }
          chunks.push(chunk);
        });
        const finish = () => {
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) if (typeof v === "string") headers[k] = v;
          resolve({ status: res.statusCode ?? 0, headers, body: Buffer.concat(chunks).toString("utf8"), truncated });
        };
        res.on("end", finish);
        res.on("close", finish);
        res.on("error", reject);
      },
    );
    const timer = setTimeout(() => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })), remaining);
    req.on("timeout", () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    req.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    req.on("close", () => clearTimeout(timer));
    req.end();
  });
}

/** Fetches https://host/path with manual, re-validated redirects. Never throws. */
export async function safeFetch(host: string, path: string, opts: { allowHttpFallback?: boolean } = {}): Promise<FetchedPage> {
  const started = Date.now();
  const deadline = started + FETCH_TIMEOUT_MS;
  const fail = (error: FetchedPage["error"], url: string): FetchedPage => ({
    ok: false,
    status: 0,
    finalUrl: url,
    headers: {},
    body: "",
    truncated: false,
    ms: Date.now() - started,
    error,
  });

  let url: URL;
  try {
    url = new URL(`https://${host}${path}`);
  } catch {
    return fail("blocked", "");
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const port = url.port;
    if ((url.protocol !== "https:" && url.protocol !== "http:") || (port && port !== "80" && port !== "443") || url.username || url.password) {
      return fail("blocked", url.origin);
    }
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) || url.hostname === "localhost") return fail("blocked", url.origin);
    try {
      const res = await requestOnce(url, deadline);
      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        if (hop === MAX_REDIRECTS) return fail("redirects", url.href);
        try {
          url = new URL(res.headers.location, url);
        } catch {
          return fail("unreachable", url.href);
        }
        continue;
      }
      return { ok: res.status >= 200 && res.status < 300, status: res.status, finalUrl: url.href, headers: res.headers, body: res.body, truncated: res.truncated, ms: Date.now() - started };
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === "EBLOCKED") return fail("blocked", url.origin);
      if (code === "ETIMEDOUT") return fail("timeout", url.origin);
      // Some sites only answer on plain http; try it once for the first hop.
      if (hop === 0 && opts.allowHttpFallback && url.protocol === "https:" && Date.now() < deadline) {
        url = new URL(`http://${host}${path}`);
        continue;
      }
      return fail("unreachable", url.origin);
    }
  }
  return fail("redirects", url.href);
}
