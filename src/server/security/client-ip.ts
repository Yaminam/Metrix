import { isIP } from "node:net";

type HeaderGetter = { get(name: string): string | null };

function validIp(value: string | null | undefined): string | null {
  const v = value?.trim();
  return v && isIP(v) ? v : null;
}

/**
 * True when `X-Real-IP` comes from our own reverse proxy and may be trusted. Off by default: on a host
 * with no proxy that overwrites it (cPanel/Passenger behind Apache, or the app port exposed directly)
 * the client chooses the header, which would let per-IP limits (trial grants, rate limits) be dodged.
 * The nginx deploy (deploy/nginx.conf) overwrites BOTH X-Real-IP and X-Forwarded-For with $remote_addr,
 * so it gets the same answer from X-Forwarded-For with or without this flag.
 */
export function trustRealIpHeader(env: string | undefined = process.env.TRUST_X_REAL_IP): boolean {
  return env === "1" || env === "true";
}

/**
 * The caller's IP as set by OUR reverse proxy. The RIGHT-most `x-forwarded-for` entry is the hop
 * appended (or written) by the nearest proxy, while everything to its left is whatever the client
 * claimed; the left-most value (what this used to read) is attacker-controlled and let per-IP rate
 * limits be dodged and audit-log IPs be forged. `x-real-ip` is used only when TRUST_X_REAL_IP=1 says
 * a proxy we run overwrites it.
 */
export function clientIpFromHeaders(headers: HeaderGetter, opts: { trustRealIp?: boolean } = {}): string | null {
  if (opts.trustRealIp ?? trustRealIpHeader()) {
    const real = validIp(headers.get("x-real-ip"));
    if (real) return real;
  }
  const parts = (headers.get("x-forwarded-for") ?? "").split(",");
  return validIp(parts[parts.length - 1]);
}
