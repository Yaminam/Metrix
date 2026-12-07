import { sectionId, type BlogSection } from "@/content/blog";
import "@/features/marketing/components/marketing.css";

// The single renderer for a post section — used by the public article and by
// the staff editor's preview, so what staff see is what gets published. All
// text is rendered as plain React children (auto-escaped); nothing here uses
// dangerouslySetInnerHTML, so authored content can never inject markup.
export function BlogSectionView({ section, accent }: { section: BlogSection; accent: string }) {
  return (
    <section id={sectionId(section.heading)} className="scroll-mt-28">
      <h2 className="mx-title text-[24px] text-text sm:text-[28px]">{section.heading}</h2>
      <p className="mt-4 text-[16.5px] leading-relaxed font-medium text-text">{section.answer}</p>

      {section.body?.map((paragraph, i) => (
        <p key={`${i}-${paragraph.slice(0, 20)}`} className="mt-4 text-[16px] leading-[1.75] text-text-muted">
          {paragraph}
        </p>
      ))}

      {section.list && section.list.length > 0 && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {section.list.map((item, i) => (
            <li key={`${i}-${item.title}`} className="mx-card !rounded-2xl p-5">
              <span aria-hidden className="block h-2 w-2 rounded-[2px]" style={{ backgroundColor: accent }} />
              <p className="mt-3 text-[15px] font-bold tracking-[-0.01em] text-text">{item.title}</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-text-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      )}

      {section.quote && (
        <blockquote className="mt-7 border-l-2 py-1 pl-6" style={{ borderColor: accent }}>
          <p className="mx-quote text-[22px] leading-snug text-text sm:text-[25px]">&ldquo;{section.quote}&rdquo;</p>
        </blockquote>
      )}
    </section>
  );
}
