import { Fragment, type ReactNode } from "react";
import { findAllMentionRanges } from "@/lib/text-match";

// Renders an AI response's markdown-flavored text (headings, bold/italic,
// lists, horizontal rules) plus brand/competitor highlighting as real React
// elements - never via dangerouslySetInnerHTML. The text this runs on is an
// external, untrusted AI response, so building HTML from it as a string
// would be an injection risk; every node produced here is a plain string or
// a real JSX element, which React always escapes and renders as text.

type Highlight = { start: number; end: number; type: "brand" | "competitor" };

function highlightMentions(text: string, brandNames: string[], competitorNames: string[]): ReactNode[] {
  const found: Highlight[] = [];
  for (const name of brandNames) {
    for (const r of findAllMentionRanges(text, name)) found.push({ ...r, type: "brand" });
  }
  for (const name of competitorNames) {
    for (const r of findAllMentionRanges(text, name)) found.push({ ...r, type: "competitor" });
  }

  // Longer/earlier match wins on overlap so nothing gets double-highlighted.
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const accepted: Highlight[] = [];
  let lastEnd = -1;
  for (const h of found) {
    if (h.start >= lastEnd) {
      accepted.push(h);
      lastEnd = h.end;
    }
  }

  if (accepted.length === 0) return [text];

  const nodes: ReactNode[] = [];
  let cursor = 0;
  accepted.forEach((h, i) => {
    if (h.start > cursor) nodes.push(text.slice(cursor, h.start));
    nodes.push(
      <mark
        key={i}
        className={
          h.type === "brand"
            ? "rounded bg-signal-wash px-0.5 font-medium text-signal-strong"
            : "rounded bg-amber-wash px-0.5 font-medium text-amber"
        }
      >
        {text.slice(h.start, h.end)}
      </mark>,
    );
    cursor = h.end;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

// Bold before italic in the alternation so "**bold**" is never mistaken for
// two adjacent italic markers.
const INLINE_RE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|_[^_]+_)/g;

function renderInline(text: string, brandNames: string[], competitorNames: string[]): ReactNode[] {
  const parts = text.split(INLINE_RE).filter((p) => p !== "");
  return parts.map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part) || /^__[^_]+__$/.test(part)) {
      return <strong key={i}>{highlightMentions(part.slice(2, -2), brandNames, competitorNames)}</strong>;
    }
    if (/^`[^`]+`$/.test(part)) {
      return (
        <code key={i} className="rounded bg-canvas px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^\*[^*]+\*$/.test(part) || /^_[^_]+_$/.test(part)) {
      return <em key={i}>{highlightMentions(part.slice(1, -1), brandNames, competitorNames)}</em>;
    }
    return <Fragment key={i}>{highlightMentions(part, brandNames, competitorNames)}</Fragment>;
  });
}

type ListItem = { ordered: boolean; text: string };

function renderBlocks(text: string, brandNames: string[], competitorNames: string[]): ReactNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let paragraphBuffer: string[] = [];
  let listBuffer: ListItem[] = [];

  const flushParagraph = (key: string) => {
    if (paragraphBuffer.length === 0) return;
    const joined = paragraphBuffer.join(" ").trim();
    if (joined) blocks.push(<p key={key}>{renderInline(joined, brandNames, competitorNames)}</p>);
    paragraphBuffer = [];
  };

  const flushList = (key: string) => {
    if (listBuffer.length === 0) return;
    const ordered = listBuffer[0].ordered;
    const Tag = ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={key} className={ordered ? "list-decimal space-y-1 pl-5" : "list-disc space-y-1 pl-5"}>
        {listBuffer.map((item, i) => (
          <li key={i}>{renderInline(item.text, brandNames, competitorNames)}</li>
        ))}
      </Tag>,
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, i) => {
    const line = rawLine.trimEnd();
    const key = `b${i}`;

    if (/^\s*$/.test(line)) {
      flushParagraph(`${key}-p`);
      flushList(`${key}-l`);
      return;
    }

    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flushParagraph(`${key}-p`);
      flushList(`${key}-l`);
      blocks.push(<hr key={key} className="border-line" />);
      return;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(line);
    if (headingMatch) {
      flushParagraph(`${key}-p`);
      flushList(`${key}-l`);
      const level = headingMatch[1].length;
      const sizeClass = level <= 2 ? "text-[0.95rem] font-semibold" : level === 3 ? "text-sm font-semibold" : "text-sm font-medium";
      blocks.push(
        <p key={key} className={`${sizeClass} text-text`}>
          {renderInline(headingMatch[2], brandNames, competitorNames)}
        </p>,
      );
      return;
    }

    const bulletMatch = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      flushParagraph(`${key}-p`);
      listBuffer.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const orderedMatch = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (orderedMatch) {
      flushParagraph(`${key}-p`);
      listBuffer.push({ ordered: true, text: orderedMatch[1] });
      return;
    }

    flushList(`${key}-l`);
    paragraphBuffer.push(line);
  });

  flushParagraph("last-p");
  flushList("last-l");

  return blocks;
}

export function FormattedResponse({
  text,
  brandNames,
  competitorNames,
}: {
  text: string;
  brandNames: string[];
  competitorNames: string[];
}) {
  return <div className="space-y-2.5 text-sm leading-relaxed text-text">{renderBlocks(text, brandNames, competitorNames)}</div>;
}
