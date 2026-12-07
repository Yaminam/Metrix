import { describe, expect, it } from "vitest";
import { hrefWith } from "@/features/staff/components/table-bits";

describe("hrefWith", () => {
  it("keeps current params and applies overrides", () => {
    expect(hrefWith("/x", { q: "a", plan: "pro" }, { page: "2" })).toBe("/x?q=a&plan=pro&page=2");
  });
  it("drops a param when overridden with undefined", () => {
    expect(hrefWith("/x", { q: "a", page: "3" }, { page: undefined })).toBe("/x?q=a");
  });
  it("returns the bare path when nothing is set", () => {
    expect(hrefWith("/x", {}, {})).toBe("/x");
  });
  it("encodes values safely", () => {
    expect(hrefWith("/x", { q: "a&b=c" }, {})).toBe("/x?q=a%26b%3Dc");
  });
});
