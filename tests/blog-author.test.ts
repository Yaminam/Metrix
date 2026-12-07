import { afterEach, describe, expect, it, vi } from "vitest";
import { authorJsonLd, blogAuthor, blogReviewer, reviewerJsonLd } from "@/lib/blog/author";

afterEach(() => vi.unstubAllEnvs());

describe("blog author", () => {
  it("defaults to the editorial team as an Organization, no reviewer", () => {
    vi.stubEnv("BLOG_AUTHOR_NAME", "");
    vi.stubEnv("BLOG_REVIEWER_NAME", "");
    const a = blogAuthor();
    expect(a.isPerson).toBe(false);
    expect(a.name).toBe("MentionIndex editorial team");
    expect(authorJsonLd(a)["@type"]).toBe("Organization");
    expect(blogReviewer()).toBeUndefined();
    expect(reviewerJsonLd()).toEqual({});
  });

  it("uses a configured person and reviewer", () => {
    vi.stubEnv("BLOG_AUTHOR_NAME", "Jane Doe");
    vi.stubEnv("BLOG_AUTHOR_TITLE", "Head of Research");
    vi.stubEnv("BLOG_AUTHOR_URL", "https://example.com/jane");
    vi.stubEnv("BLOG_REVIEWER_NAME", "John Roe");
    expect(authorJsonLd()).toEqual({ "@type": "Person", name: "Jane Doe", url: "https://example.com/jane", jobTitle: "Head of Research" });
    expect(reviewerJsonLd()).toEqual({ reviewedBy: { "@type": "Person", name: "John Roe" } });
  });
});
