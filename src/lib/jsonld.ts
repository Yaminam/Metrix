/**
 * Serialises structured data for an inline `<script type="application/ld+json">`.
 * Plain JSON.stringify leaves "<" as-is, so a value containing "</script>" would end
 * the script tag and let the rest run as HTML. Escaping "<" (and the two JS line
 * separators) keeps the output valid JSON and inert inside a script element.
 */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(new RegExp("\u2028", "g"), "\\u2028")
    .replace(new RegExp("\u2029", "g"), "\\u2029");
}
