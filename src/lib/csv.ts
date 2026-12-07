// The one CSV cell escaper. Pure, so client components can use it too.
//
// Cells that start with = + - @ tab or CR are read as formulas by Excel and Sheets. Prefixing a single
// quote makes them plain text. Real numbers are left alone. Every CSV built anywhere in src must go
// through this (tests/csv-safety.test.ts fails if an export builder does not).
export function csvEscape(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (typeof value !== "number" && /^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+(\.\d+)?%?$/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** One CSV line from any values, every cell escaped. */
export function csvLine(values: readonly (string | number | null | undefined)[]): string {
  return values.map(csvEscape).join(",");
}
