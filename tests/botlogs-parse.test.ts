import { describe, expect, it } from "vitest";
import { cleanPath, LineParser, parseClfTime, parseCombinedLine, parseCsvHeader, parseJsonLine, parseTimestamp } from "@/lib/botlogs/parse";

const GPT = "Mozilla/5.0 AppleWebKit/537.36; compatible; GPTBot/1.1; +https://openai.com/gptbot";

describe("cleanPath", () => {
  it("drops query, fragment, scheme and host", () => {
    expect(cleanPath("/a/b?utm=1&email=x@y.com#top")).toBe("/a/b");
    expect(cleanPath("https://example.com/pricing?x=1")).toBe("/pricing");
    expect(cleanPath("http://example.com")).toBe("/");
    expect(cleanPath("/?q=secret")).toBe("/");
  });
  it("normalises slashes and trailing slash", () => {
    expect(cleanPath("//a///b//")).toBe("/a/b");
    expect(cleanPath("/")).toBe("/");
  });
  it("strips control characters, caps length and rejects non-paths", () => {
    expect(cleanPath("/a\u0000b\u001Fc")).toBe("/abc");
    expect(cleanPath("/" + "x".repeat(500))).toHaveLength(300);
    expect(cleanPath("")).toBeNull();
    expect(cleanPath("noslash")).toBeNull();
  });
  it("decodes percent-encoding and survives a bad sequence", () => {
    expect(cleanPath("/caf%C3%A9")).toBe("/café");
    expect(cleanPath("/bad%E0%A4%A")).toBe("/bad%E0%A4%A");
  });
});

describe("timestamps", () => {
  it("parses nginx time with offsets", () => {
    expect(parseClfTime("10/Oct/2026:13:55:36 +0000")).toBe(Date.UTC(2026, 9, 10, 13, 55, 36));
    expect(parseClfTime("10/Oct/2026:01:00:00 +0530")).toBe(Date.UTC(2026, 9, 9, 19, 30, 0));
    expect(parseClfTime("10/Oct/2026:01:00:00 -0500")).toBe(Date.UTC(2026, 9, 10, 6, 0, 0));
    expect(parseClfTime("garbage")).toBeNull();
    expect(parseClfTime("10/Foo/2026:13:55:36 +0000")).toBeNull();
  });
  it("accepts ISO, seconds, milliseconds and nanoseconds", () => {
    const ms = Date.UTC(2026, 8, 1, 12, 0, 0);
    expect(parseTimestamp("2026-09-01T12:00:00Z")).toBe(ms);
    expect(parseTimestamp(ms / 1000)).toBe(ms);
    expect(parseTimestamp(String(ms))).toBe(ms);
    expect(parseTimestamp(ms * 1e6)).toBe(ms);
    expect(parseTimestamp("nope")).toBeNull();
    expect(parseTimestamp(12345)).toBeNull();
  });
});

describe("combined and common log lines", () => {
  const combined = `203.0.113.7 - - [10/Oct/2026:13:55:36 +0000] "GET /pricing?ref=abc HTTP/1.1" 200 5316 "https://example.org/x?token=1" "${GPT}"`;

  it("keeps time, path, status and user agent only", () => {
    const hit = parseCombinedLine(combined);
    expect(hit).toEqual({ time: Date.UTC(2026, 9, 10, 13, 55, 36), path: "/pricing", status: 200, userAgent: GPT });
    expect(JSON.stringify(hit)).not.toContain("203.0.113.7");
    expect(JSON.stringify(hit)).not.toContain("token");
  });

  it("reads IPv6 clients", () => {
    const hit = parseCombinedLine(`2001:db8::1 - - [10/Oct/2026:13:55:36 +0000] "GET /a HTTP/2.0" 404 10 "-" "GPTBot/1.1"`);
    expect(hit?.path).toBe("/a");
    expect(hit?.status).toBe(404);
  });

  it("handles a common-format line (no referrer or user agent)", () => {
    const hit = parseCombinedLine(`1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET /x HTTP/1.1" 200 12`);
    expect(hit).toMatchObject({ path: "/x", userAgent: "" });
  });

  it("unescapes quotes inside a user agent", () => {
    const hit = parseCombinedLine(`1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET /x HTTP/1.1" 200 12 "-" "Bot \\"GPTBot\\" v1"`);
    expect(hit?.userAgent).toBe('Bot "GPTBot" v1');
  });

  it("accepts a bare request target and a dash size", () => {
    expect(parseCombinedLine(`1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET /a HTTP/1.1" 304 - "-" "x"`)?.status).toBe(304);
  });

  it("returns null for malformed lines", () => {
    expect(parseCombinedLine("")).toBeNull();
    expect(parseCombinedLine("not a log line")).toBeNull();
    expect(parseCombinedLine(`1.2.3.4 - - [bad time] "GET /x HTTP/1.1" 200 1`)).toBeNull();
    expect(parseCombinedLine(`1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET  HTTP/1.1" 200 1`)?.path ?? null).not.toBe("undefined");
  });
});

describe("JSON lines", () => {
  it("reads Cloudflare Logpush", () => {
    const line = JSON.stringify({ ClientRequestPath: "/docs/a?x=1", ClientRequestUserAgent: GPT, EdgeResponseStatus: 200, EdgeStartTimestamp: "2026-09-01T12:00:00Z", ClientIP: "1.2.3.4" });
    const hit = parseJsonLine(line);
    expect(hit).toEqual({ time: Date.UTC(2026, 8, 1, 12), path: "/docs/a", status: 200, userAgent: GPT });
    expect(JSON.stringify(hit)).not.toContain("1.2.3.4");
  });
  it("reads generic key aliases and nested request objects", () => {
    expect(parseJsonLine(JSON.stringify({ path: "/a", userAgent: "x", statusCode: 200, timestamp: 1788264000000 }))?.path).toBe("/a");
    expect(parseJsonLine(JSON.stringify({ timestamp: 1788264000, request: { path: "/b", userAgent: "y" }, statusCode: 500 }))?.status).toBe(500);
  });
  it("rejects invalid JSON, arrays and lines with missing fields", () => {
    expect(parseJsonLine("{not json")).toBeNull();
    expect(parseJsonLine("[1,2]")).toBeNull();
    expect(parseJsonLine(JSON.stringify({ path: "/a" }))).toBeNull();
    expect(parseJsonLine(JSON.stringify({ path: "/a", userAgent: "x", statusCode: 999, timestamp: 1788264000 }))).toBeNull();
  });
});

describe("LineParser", () => {
  it("detects CSV with a header and parses rows", () => {
    const p = new LineParser();
    expect(p.parse("ClientRequestPath,ClientRequestUserAgent,EdgeResponseStatus,EdgeStartTimestamp")).toBeNull();
    const hit = p.parse(`/a?x=1,"Bot, GPTBot/1.1",200,2026-09-01T12:00:00Z`);
    expect(hit).toMatchObject({ path: "/a", status: 200, userAgent: "Bot, GPTBot/1.1" });
    expect(p.detectedFormat).toBe("csv");
  });
  it("detects JSON lines and labels Cloudflare", () => {
    const p = new LineParser();
    p.parse(JSON.stringify({ ClientRequestPath: "/a", ClientRequestUserAgent: "x", EdgeResponseStatus: 200, EdgeStartTimestamp: 1788264000000000000 }));
    expect(p.detectedFormat).toBe("cloudflare");
  });
  it("detects combined logs and reports mixed input", () => {
    const p = new LineParser();
    p.parse(`1.2.3.4 - - [10/Oct/2026:13:55:36 +0000] "GET /a HTTP/1.1" 200 1 "-" "x"`);
    expect(p.detectedFormat).toBe("combined");
    p.parse(JSON.stringify({ path: "/a", userAgent: "x", statusCode: 200, timestamp: 1788264000000 }));
    expect(p.detectedFormat).toBe("mixed");
  });
  it("ignores blank and garbage lines", () => {
    const p = new LineParser();
    expect(p.parse("   ")).toBeNull();
    expect(p.parse("random text")).toBeNull();
    expect(p.detectedFormat).toBe("unknown");
  });
  it("finds the CSV header only when all four fields are named", () => {
    expect(parseCsvHeader("path,ua,status")).toBeNull();
    expect(parseCsvHeader("path,user_agent,status,time")).toEqual({ path: 0, ua: 1, status: 2, time: 3 });
  });
});
