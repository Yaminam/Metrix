import { describe, expect, it } from "vitest";
import { addDaysIso, cycleIndex, cycleStart, cyclesInTerm, daysBetween, nextReset, termCovers } from "@/lib/billing/cycles";

describe("cycleStart", () => {
  it("anchors every cycle to the term start (no drift after a short month)", () => {
    expect([0, 1, 2, 3].map((n) => cycleStart("2026-01-31", n))).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });
  it("handles a leap year", () => {
    expect(cycleStart("2028-01-31", 1)).toBe("2028-02-29");
    expect(cycleStart("2028-01-30", 1)).toBe("2028-02-29");
  });
  it("crosses year boundaries", () => {
    expect(cycleStart("2026-11-15", 2)).toBe("2027-01-15");
    expect(cycleStart("2026-12-31", 2)).toBe("2027-02-28");
  });
  it("matches the values asserted in the SQL suite", () => {
    expect(cycleStart("2026-01-31", 1)).toBe("2026-02-28");
    expect(cycleStart("2026-01-31", 2)).toBe("2026-03-31");
  });
});

describe("cycleIndex", () => {
  it("picks the cycle that contains the date", () => {
    expect(cycleIndex("2026-01-31", 12, "2026-02-27")).toBe(0);
    expect(cycleIndex("2026-01-31", 12, "2026-02-28")).toBe(1);
    expect(cycleIndex("2026-01-31", 12, "2026-03-30")).toBe(1);
    expect(cycleIndex("2026-01-31", 12, "2026-03-31")).toBe(2);
  });
  it("never goes past the last cycle of the term, or before the first", () => {
    expect(cycleIndex("2026-01-31", 12, "2027-01-31")).toBe(11);
    expect(cycleIndex("2026-01-31", 12, "2030-01-01")).toBe(11);
    expect(cycleIndex("2026-01-31", 1, "2026-02-28")).toBe(0);
    expect(cycleIndex("2026-03-10", 12, "2026-03-01")).toBe(0);
  });
});

describe("cyclesInTerm", () => {
  it("gives one strictly increasing start per month", () => {
    const c = cyclesInTerm("2026-01-31", 12);
    expect(c).toHaveLength(12);
    expect(new Set(c).size).toBe(12);
    expect([...c].sort()).toEqual(c);
  });
});

describe("nextReset", () => {
  const monthly = { termStart: "2026-09-28", termEnd: "2026-10-28", months: 1 };
  const annual = { termStart: "2026-01-31", termEnd: "2027-01-31", months: 12 };
  it("a monthly term resets on its end date (renewal)", () => {
    expect(nextReset(monthly, "2026-09-28")).toBe("2026-10-28");
    expect(nextReset(monthly, "2026-10-28")).toBe("2026-10-28");
  });
  it("an annual term resets on the next monthly cycle, then at renewal", () => {
    expect(nextReset(annual, "2026-02-10")).toBe("2026-02-28");
    expect(nextReset(annual, "2026-12-31")).toBe("2027-01-31");
  });
  it("is null when the term does not cover the date", () => {
    expect(nextReset(monthly, "2026-09-27")).toBeNull();
    expect(nextReset(monthly, "2026-10-29")).toBeNull();
    expect(termCovers(monthly, "2026-10-28")).toBe(true);
  });
});

describe("date helpers", () => {
  it("counts days and adds days in UTC", () => {
    expect(daysBetween("2026-09-28", "2026-10-28")).toBe(30);
    expect(daysBetween("2026-10-28", "2026-09-28")).toBe(-30);
    expect(addDaysIso("2026-02-27", 2)).toBe("2026-03-01");
  });
});
