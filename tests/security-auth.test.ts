import { describe, expect, it, vi } from "vitest";
import { safeNextPath } from "@/lib/terms-acceptance";
import { clientIpFromHeaders } from "@/server/security/client-ip";
import { verifyBearerSecret } from "@/server/security/verify-bearer";
import { authErrorMessage, isWeakPasswordError } from "@/lib/auth-errors";
import { normalizePath } from "@/server/supabase/proxy";
import { visitorCountry } from "@/server/security/geo";

const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });

describe("safeNextPath", () => {
  it("keeps normal on-site paths", () => {
    expect(safeNextPath("/orgs/1/projects/2")).toBe("/orgs/1/projects/2");
    expect(safeNextPath("/dashboard?tab=x")).toBe("/dashboard?tab=x");
  });
  it.each([
    ["//evil.com"],
    ["/\\evil.com"],
    ["/%5Cevil.com"],
    ["/%2Fevil.com/%2F"],
    ["https://evil.com"],
    ["evil.com"],
    ["/ evil"],
    ["/a\tb"],
    ["/a\nb"],
    ["/%0d%0aSet-Cookie:x"],
    ["/accept-terms?next=/"],
    ["/%E0%A4%A"],
  ])("rejects %s", (raw) => {
    expect(safeNextPath(raw)).toBe("/dashboard");
  });
  it("falls back on empty input", () => {
    expect(safeNextPath(null)).toBe("/dashboard");
    expect(safeNextPath("")).toBe("/dashboard");
  });
});

describe("clientIpFromHeaders", () => {
  it("prefers x-real-ip only when our proxy is trusted to overwrite it (TRUST_X_REAL_IP)", () => {
    expect(clientIpFromHeaders(h({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "1.1.1.1, 2.2.2.2" }), { trustRealIp: true })).toBe("203.0.113.9");
    // Untrusted by default: a client-chosen x-real-ip must not pick the IP the per-IP limits count.
    expect(clientIpFromHeaders(h({ "x-real-ip": "203.0.113.9", "x-forwarded-for": "1.1.1.1, 2.2.2.2" }), { trustRealIp: false })).toBe("2.2.2.2");
    expect(clientIpFromHeaders(h({ "x-real-ip": "203.0.113.9" }), { trustRealIp: false })).toBeNull();
  });
  it("gives the nginx deploy the same IP either way (it overwrites both headers with $remote_addr)", () => {
    const nginx = h({ "x-real-ip": "198.51.100.4", "x-forwarded-for": "198.51.100.4" });
    expect(clientIpFromHeaders(nginx, { trustRealIp: true })).toBe("198.51.100.4");
    expect(clientIpFromHeaders(nginx, { trustRealIp: false })).toBe("198.51.100.4");
  });
  it("uses the RIGHT-most forwarded hop, not the client-supplied left-most one", () => {
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "6.6.6.6, 198.51.100.7" }))).toBe("198.51.100.7");
  });
  it("ignores values that are not IPs", () => {
    expect(clientIpFromHeaders(h({ "x-real-ip": "not-an-ip", "x-forwarded-for": "6.6.6.6, <script>" }))).toBeNull();
    expect(clientIpFromHeaders(h({}))).toBeNull();
  });
  it("accepts IPv6", () => {
    expect(clientIpFromHeaders(h({ "x-real-ip": "2001:db8::1" }), { trustRealIp: true })).toBe("2001:db8::1");
    expect(clientIpFromHeaders(h({ "x-forwarded-for": "2001:db8::2" }))).toBe("2001:db8::2");
  });
});

describe("verifyBearerSecret", () => {
  it("accepts the exact secret only", () => {
    expect(verifyBearerSecret("Bearer s3cret", "s3cret")).toBe(true);
    expect(verifyBearerSecret("Bearer s3cret ", "s3cret")).toBe(false);
    expect(verifyBearerSecret("Bearer nope", "s3cret")).toBe(false);
    expect(verifyBearerSecret("s3cret", "s3cret")).toBe(false);
  });
  it("fails closed when the secret or header is missing", () => {
    expect(verifyBearerSecret("Bearer ", undefined)).toBe(false);
    expect(verifyBearerSecret(null, "s3cret")).toBe(false);
    expect(verifyBearerSecret("Bearer x", "")).toBe(false);
  });
});

describe("auth error codes", () => {
  it("maps known codes and hides everything else", () => {
    expect(authErrorMessage("credentials")).toMatch(/Incorrect email or password/);
    expect(authErrorMessage("<b>Call 555-0100 to verify</b>")).toBe("Something went wrong. Please try again.");
    expect(authErrorMessage("constructor")).toBe("Something went wrong. Please try again.");
    expect(authErrorMessage(undefined)).toBeNull();
  });
  it("detects weak-password errors without exposing the provider text", () => {
    expect(isWeakPasswordError({ code: "weak_password" })).toBe(true);
    expect(isWeakPasswordError({ message: "Password should be at least 6 characters" })).toBe(true);
    expect(isWeakPasswordError({ message: "User already registered" })).toBe(false);
  });
});

describe("normalizePath (proxy)", () => {
  it("decodes and collapses so /staff cannot be smuggled in encoded", () => {
    expect(normalizePath("/%73taff/users")).toBe("/staff/users");
    expect(normalizePath("//staff")).toBe("/staff");
    expect(normalizePath("/%2F%2Fstaff")).toBe("/staff");
    expect(normalizePath("/blog")).toBe("/blog");
    expect(normalizePath("/bad%E0%A4%A")).toBe("/bad%E0%A4%A");
  });
});

describe("visitorCountry", () => {
  it("ignores cf-ipcountry unless TRUST_CF_IPCOUNTRY=1", () => {
    vi.stubEnv("TRUST_CF_IPCOUNTRY", "");
    expect(visitorCountry({ headers: new Headers({ "cf-ipcountry": "IN" }) })).toBeNull();
    vi.stubEnv("TRUST_CF_IPCOUNTRY", "1");
    expect(visitorCountry({ headers: new Headers({ "cf-ipcountry": "IN" }) })).toBe("IN");
    vi.unstubAllEnvs();
  });
});
