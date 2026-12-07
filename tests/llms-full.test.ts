import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/blog/service", () => ({
  getPublishedBlogPosts: async () => [
    {
      slug: "sample-post",
      title: "Sample post",
      description: "d",
      inShort: "A sample is a small example.",
      category: "Fundamentals",
      published: "2026-10-04",
      updated: "2026-10-04",
      readingMinutes: 3,
      keywords: [],
      takeaways: [],
      sections: [{ heading: "What is a sample?", answer: "A sample is a small example.", body: ["More detail."], list: [{ title: "Part", body: "Detail." }] }],
      faq: [{ q: "Is it real?", a: "Yes." }],
      related: [],
    },
  ],
}));

import { GET } from "@/app/(feeds)/llms-full.txt/route";
import { COMPARE_ENTRIES } from "@/content/compare";

describe("llms-full.txt", () => {
  it("serves plain text with every guide in full and every comparison", async () => {
    const res = await GET();
    expect(res.headers.get("content-type")).toContain("text/plain");
    const text = await res.text();
    expect(text).toContain("## Sample post");
    expect(text).toContain("URL: https://haylow.ai/blog/sample-post");
    expect(text).toContain("### What is a sample?");
    expect(text).toContain("A sample is a small example.");
    expect(text).toContain("- Part: Detail.");
    expect(text).toContain("Q: Is it real?");
    for (const e of COMPARE_ENTRIES) expect(text).toContain(`/compare/${e.slug}`);
  });
  it("uses the renamed pricing comparison, not the old product name", async () => {
    const text = await (await GET()).text();
    expect(text).toContain("/compare/metrix-pricing-india");
    expect(text).not.toContain("visibility-os-pricing-india");
  });
});
