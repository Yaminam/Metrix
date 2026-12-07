import { beforeEach, describe, expect, it } from "vitest";
import { isPrivateAddress, normalizeDomain, safeFetch } from "@/server/readiness/net";
import { allowReadinessCheck, resetReadinessLimits } from "@/lib/readiness/limit";

describe("normalizeDomain", () => {
  it("strips scheme, path, credentials and default ports", () => {
    expect(normalizeDomain("https://User:pw@Example.COM:443/a/b?q=1#x")).toBe("example.com");
    expect(normalizeDomain("  www.example.co.in/ ")).toBe("www.example.co.in");
    expect(normalizeDomain("example.com.")).toBe("example.com");
  });
  it.each([
    "127.0.0.1",
    "http://127.0.0.1",
    "localhost",
    "http://localhost:80",
    "169.254.169.254",
    "[::1]",
    "http://[::ffff:127.0.0.1]/",
    "2130706433",
    "0x7f.1",
    "10.0.0.1",
    "example.com:8080",
    "example.com:22",
    "intranet.local",
    "metadata.internal",
    "nodots",
    "",
    "a b.com",
    "-bad-.com",
    "ftp://example.com:21",
  ])("rejects %s", (input) => {
    expect(normalizeDomain(input)).toBeNull();
  });
});

describe("isPrivateAddress", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:10.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::"])("blocks %s", (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });
  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "104.18.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows %s", (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });
  it("treats garbage as private", () => {
    expect(isPrivateAddress("not-an-ip")).toBe(true);
  });
});

describe("safeFetch", () => {
  it("refuses IP literals and localhost without touching the network", async () => {
    for (const host of ["127.0.0.1", "localhost", "169.254.169.254", "[::1]"]) {
      const r = await safeFetch(host, "/");
      expect(r.ok).toBe(false);
      expect(r.error).toBe("blocked");
    }
  });
  it("blocks a hostname that resolves to loopback", async () => {
    // localtest.me and *.nip.io style names resolve to 127.0.0.1; use the system loopback name instead.
    const r = await safeFetch("localhost.localdomain", "/");
    expect(r.ok).toBe(false);
    expect(["blocked", "unreachable"]).toContain(r.error);
  });
});

describe("allowReadinessCheck", () => {
  beforeEach(() => resetReadinessLimits());
  it("allows 8 per hour per IP, then blocks, then recovers", () => {
    const t = 1_000_000;
    for (let i = 0; i < 8; i++) expect(allowReadinessCheck("1.1.1.1", t + i)).toBe(true);
    expect(allowReadinessCheck("1.1.1.1", t + 10)).toBe(false);
    expect(allowReadinessCheck("2.2.2.2", t + 10)).toBe(true);
    expect(allowReadinessCheck("1.1.1.1", t + 3_600_001 + 8)).toBe(true);
  });
  it("caps the global rate at 300 per hour", () => {
    const t = 5_000_000;
    let ok = 0;
    for (let i = 0; i < 400; i++) if (allowReadinessCheck(`10.0.${Math.floor(i / 250)}.${i % 250}`, t + i)) ok++;
    expect(ok).toBe(300);
  });
});
