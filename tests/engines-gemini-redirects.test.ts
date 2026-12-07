import { describe, expect, it, vi } from "vitest";
import { isGroundingRedirect, resolveGroundingCitations } from "@/server/engines/gemini-redirects";

const R = (id: string) => `https://vertexaisearch.cloud.google.com/grounding-api-redirect/${id}`;

function redirectTo(map: Record<string, string | null | "throw">) {
  return vi.fn(async (url: string | URL | Request) => {
    const target = map[String(url)];
    if (target === "throw") throw new Error("timeout");
    return new Response(null, { status: target ? 302 : 200, headers: target ? { location: target } : {} });
  }) as unknown as typeof fetch;
}

describe("isGroundingRedirect", () => {
  it("matches only the grounding redirect path", () => {
    expect(isGroundingRedirect(R("abc"))).toBe(true);
    expect(isGroundingRedirect("https://vertexaisearch.cloud.google.com/other")).toBe(false);
    expect(isGroundingRedirect("https://example.com/x")).toBe(false);
  });
});

describe("resolveGroundingCitations", () => {
  it("replaces redirects with the real URL and domain, keeping the title", async () => {
    const f = redirectTo({ [R("a")]: "https://www.example.com/post?x=1" });
    const out = await resolveGroundingCitations([{ url: R("a"), title: "example.com", domain: "example.com" }], f);
    expect(out).toEqual([{ url: "https://www.example.com/post?x=1", title: "example.com", domain: "example.com" }]);
    expect(f).toHaveBeenCalledWith(R("a"), expect.objectContaining({ redirect: "manual" }));
  });

  it("keeps the original link and hint when resolving fails or has no Location", async () => {
    const f = redirectTo({ [R("a")]: "throw", [R("b")]: null });
    const input = [
      { url: R("a"), title: "a.com", domain: "a.com" },
      { url: R("b"), title: "b.com", domain: "b.com" },
    ];
    expect(await resolveGroundingCitations(input, f)).toEqual(input);
  });

  it("ignores a Location that points back at the redirect host or a non-http scheme", async () => {
    const f = redirectTo({ [R("a")]: R("loop"), [R("b")]: "javascript:alert(1)" });
    const input = [{ url: R("a"), domain: "a.com" }, { url: R("b"), domain: "b.com" }];
    expect(await resolveGroundingCitations(input, f)).toEqual(input);
  });

  it("leaves normal URLs alone without any fetch, and dedupes resolved duplicates in order", async () => {
    const f = redirectTo({ [R("a")]: "https://x.com/p", [R("b")]: "https://x.com/p" });
    const out = await resolveGroundingCitations(
      [{ url: "https://y.com/q" }, { url: R("a"), domain: "x.com" }, { url: R("b"), domain: "x.com" }],
      f,
    );
    expect(out.map((c) => c.url)).toEqual(["https://y.com/q", "https://x.com/p"]);
    expect(f).toHaveBeenCalledTimes(2);

    const g = redirectTo({});
    await resolveGroundingCitations([{ url: "https://y.com/q" }], g);
    expect(g).not.toHaveBeenCalled();
  });

  it("limits concurrency", async () => {
    let active = 0;
    let peak = 0;
    const f = vi.fn(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return new Response(null, { status: 302, headers: { location: "https://z.com/1" } });
    }) as unknown as typeof fetch;
    await resolveGroundingCitations(Array.from({ length: 12 }, (_, i) => ({ url: R(String(i)) })), f);
    expect(peak).toBeLessThanOrEqual(5);
  });
});
