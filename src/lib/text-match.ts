// Shared literal name-matching: case-insensitive, word-bounded, tolerant of
// a missing/extra possessive apostrophe ("Brand's" vs "Brands"). Used both
// server-side by mention extraction (src/server/engines/extract.ts) and
// client-side by Run History highlighting, so both agree on what counts as
// a literal mention of a name - and so highlighting only ever produces plain
// strings and React elements, never raw HTML, since the text it runs on is
// untrusted (an external AI response).

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildMentionRegex(name: string, flags: string): RegExp | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const pattern = escapeRegex(trimmed).replace(/['’]/g, "['’]?");
  try {
    return new RegExp(`\\b${pattern}(?:['’]s)?\\b`, flags);
  } catch {
    return null;
  }
}

export function findFirstMentionIndex(text: string, name: string): number {
  const re = buildMentionRegex(name, "i");
  if (!re) return -1;
  const match = re.exec(text);
  return match ? match.index : -1;
}

export type MentionRange = { start: number; end: number };

export function findAllMentionRanges(text: string, name: string): MentionRange[] {
  const re = buildMentionRegex(name, "gi");
  if (!re) return [];
  const ranges: MentionRange[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
    if (match[0].length === 0) re.lastIndex += 1;
  }
  return ranges;
}
