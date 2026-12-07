import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { csvEscape, csvLine } from "@/lib/csv";
import { csvEscape as reportsCsvEscape } from "@/lib/reports/csv-reports";

const SRC = join(process.cwd(), "src");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

const rel = (f: string) => relative(process.cwd(), f);

describe("every staff page guards itself (a layout alone does not gate a partial render)", () => {
  const pages = walk(join(SRC, "app", "(staff)", "staff")).filter((f) => /[\\/]page\.tsx$/.test(f));

  it("finds the staff pages", () => expect(pages.length).toBeGreaterThan(20));

  for (const file of pages) {
    it(`${rel(file)} calls requireStaffPage() before anything else`, () => {
      const src = readFileSync(file, "utf8");
      const start = src.search(/export default (async )?function/);
      expect(start, "no default export").toBeGreaterThan(-1);
      const body = src.slice(start);
      const guard = body.search(/(?:const [\w{}, ]+ = )?await requireStaffPage\(\)/);
      expect(guard, "requireStaffPage() is missing").toBeGreaterThan(-1);
      const before = body.slice(0, guard);
      // Nothing that touches data or awaits something else may run before the guard.
      expect(before).not.toMatch(/await (?!requireStaffPage)/);
      expect(before).not.toMatch(/createServiceClient\(|createClient\(/);
    });
  }
});

describe("every CSV export goes through the formula-safe escaper", () => {
  const files = walk(SRC);
  // A file that ASSEMBLES a CSV: it sets a text/csv content type and joins rows itself. (A file that only
  // downloads a CSV built elsewhere, like the reports list, is covered through the builder it calls.)
  const builders = files.filter((f) => {
    const src = readFileSync(f, "utf8");
    const setsCsvType = /(?:["']Content-Type["']\s*:|type\s*:)\s*["']text\/csv/.test(src);
    const assemblesRows = /lines\.push|\.join\(["']\\n["']\)/.test(src) || /csvLine|csvEscape/.test(src);
    const joinsCells = /lines\.push/.test(src) && /\.join\(","\)/.test(src);
    return (setsCsvType && assemblesRows) || joinsCells;
  });

  it("finds the CSV builders", () => expect(builders.length).toBeGreaterThanOrEqual(3));

  for (const file of builders) {
    it(`${rel(file)} escapes every cell with csvEscape/csvLine`, () => {
      const src = readFileSync(file, "utf8");
      const imports = src.match(/import[^;]*from\s*["']@\/lib\/(?:csv|reports\/csv-reports)["']/g) ?? [];
      expect(imports.join("\n"), "must import csvEscape/csvLine from the shared module").toMatch(/csvEscape|csvLine/);
      // No hand-rolled quoting next to it.
      expect(src).not.toMatch(/\.replace\(\/"\/g,\s*['"]""['"]\)/);
    });
  }
});

describe("csvEscape (shared)", () => {
  const formulas = ["=1+1", "+cmd|' /C calc'!A0", "-2+3", "@SUM(A1)", "\tX", "\rX", '=HYPERLINK("http://x","y")'];

  it("neutralises formula starts in every position of a line", () => {
    for (const f of formulas) {
      const cell = csvEscape(f).replace(/^"/, "");
      expect(cell.startsWith("'")).toBe(true);
    }
    const line = csvLine(["ok", "=evil()", 3, null, undefined, "@x"]);
    expect(line.split(",").slice(0, 2)).toEqual(["ok", "'=evil()"]);
    expect(line).toContain("'@x");
  });

  it("leaves real numbers and plain text alone", () => {
    expect(csvEscape(-4.5)).toBe("-4.5");
    expect(csvEscape("-4.5")).toBe("-4.5");
    expect(csvEscape("+12%")).toBe("+12%");
    expect(csvEscape("hello")).toBe("hello");
    expect(csvEscape(null)).toBe("");
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(csvEscape('a,"b"')).toBe('"a,""b"""');
    expect(csvEscape("a\nb")).toBe('"a\nb"');
  });

  it("is the same function the reports use", () => expect(reportsCsvEscape).toBe(csvEscape));
});
