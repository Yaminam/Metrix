import { Quote } from "lucide-react";
import { sectionId, type BlogSection } from "@/lib/blog-content";

// The single renderer for a post section — used by the public article and by
// the staff editor's preview, so what staff see is what gets published. All
// text is rendered as plain React children (auto-escaped); nothing here uses
// dangerouslySetInnerHTML, so authored content can never inject markup.
export function BlogSectionView({ section, accent }: { section: BlogSection; accent: string }) {
  return (
    <section id={sectionId(section.heading)} className="scroll-mt-28">
      <h2 className="text-[21px] leading-snug font-bold tracking-[-0.02em] text-text sm:text-[24px]">{section.heading}</h2>
      <p className="mt-3 text-[15.5px] leading-relaxed font-medium text-text">{section.answer}</p>

      {section.body?.map((paragraph, i) => (
        <p key={`${i}-${paragraph.slice(0, 20)}`} className="mt-3.5 text-[15px] leading-relaxed text-text-muted">
          {paragraph}
        </p>
      ))}

      {section.list && section.list.length > 0 && (
        <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {section.list.map((item, i) => (
            <li key={`${i}-${item.title}`} className="rounded-xl border border-line bg-paper p-4">
              <p className="text-[13.5px] font-semibold text-text">{item.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-text-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      )}

      {section.quote && (
        <blockquote className="mt-5 flex gap-3 rounded-xl border-l-2 bg-paper p-4" style={{ borderColor: accent }}>
          <Quote className="h-4 w-4 shrink-0" style={{ color: accent }} />
          <p className="text-[14.5px] leading-relaxed font-medium text-text">{section.quote}</p>
        </blockquote>
      )}
    </section>
  );
}
