import { describe, expect, it } from "vitest";
import { buildChatRows, buildChatStats, isUuid, normaliseSearchQueries, parseMentioned, parsePage, totalPages } from "@/lib/metrics/chats";

describe("chats helpers", () => {
  it("builds stats", () => {
    expect(buildChatStats({ total_answers: "40", answers_mentioned: "10", answers_web_search: "30", avg_sources: "2.04" })).toEqual({
      totalAnswers: 40, answersMentioned: 10, webSearchPct: 75, avgSources: 2,
    });
    expect(buildChatStats(undefined)).toEqual({ totalAnswers: 0, answersMentioned: 0, webSearchPct: 0, avgSources: 0 });
  });
  it("maps rows and tolerates null brands", () => {
    const [r] = buildChatRows([{ check_id: "c", prompt_id: "p", prompt_text: "q", engine_id: "gemini", run_at: "2026-01-01T00:00:00Z", mentioned: true, answer_position: 2, source_count: "3", web_search: true, brands: null, total_count: 9 }]);
    expect(r).toMatchObject({ checkId: "c", position: 2, sourceCount: 3, brands: [] });
  });
  it("clamps page numbers", () => {
    expect(parsePage(undefined, 5)).toBe(1);
    expect(parsePage("abc", 5)).toBe(1);
    expect(parsePage("-3", 5)).toBe(1);
    expect(parsePage("9", 5)).toBe(5);
    expect(parsePage("3", 5)).toBe(3);
    expect(totalPages(0)).toBe(1);
    expect(totalPages(26)).toBe(2);
    expect(totalPages(25)).toBe(1);
  });
  it("parses the mention filter", () => {
    expect(parseMentioned("yes")).toBe(true);
    expect(parseMentioned("no")).toBe(false);
    expect(parseMentioned("x")).toBeNull();
  });
  it("normalises search queries", () => {
    expect(normaliseSearchQueries(["a", " b ", "", { query: "c" }, 4, null])).toEqual(["a", "b", "c"]);
    expect(normaliseSearchQueries("nope")).toEqual([]);
  });
  it("validates uuids", () => {
    expect(isUuid("66666666-6666-6666-6666-000000000005")).toBe(true);
    expect(isUuid("x")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});
