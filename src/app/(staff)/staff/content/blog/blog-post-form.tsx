"use client";


import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createBlogPost, updateBlogPost, setBlogPostStatus, deleteBlogPost, type BlogPostInput } from "./actions";
import { Panel, StatusPill } from "@/features/staff/components/ui";
import { BlogSectionView } from "@/features/blog/components/section-view";
import type { BlogSection } from "@/content/blog";
import { SectionsEditor } from "./sections-editor";

const CATEGORIES = ["Fundamentals", "Strategy", "Playbook", "Measurement"];

type ExistingPost = {
  id: string;
  slug: string;
  title: string;
  description: string;
  in_short: string;
  category: string;
  reading_minutes: number;
  keywords: string[];
  takeaways: string[];
  related: { label: string; href: string }[];
  faq: { q: string; a: string }[];
  sections: unknown;
  status: "draft" | "published";
};

const inputClass = "w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13.5px] text-text outline-none placeholder:text-text-faint focus:border-text-faint focus:ring-2 focus:ring-line";
const labelClass = "text-[11.5px] font-semibold tracking-[0.06em] text-text-muted uppercase";

function relatedToText(related: { label: string; href: string }[]) {
  return related.map((r) => `${r.label} | ${r.href}`).join("\n");
}
function textToRelated(text: string): { label: string; href: string }[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, href] = line.split("|").map((s) => s.trim());
      return { label: label ?? line, href: href ?? "#" };
    });
}
function faqToText(faq: { q: string; a: string }[]) {
  return faq.map((f) => `${f.q}\n${f.a}`).join("\n\n");
}
function textToFaq(text: string): { q: string; a: string }[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [q, ...rest] = block.split("\n");
      return { q: q.trim(), a: rest.join(" ").trim() };
    });
}

export function BlogPostForm({ existing, adminBase }: { existing?: ExistingPost; adminBase: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [slug, setSlug] = useState(existing?.slug ?? "");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [inShort, setInShort] = useState(existing?.in_short ?? "");
  const [category, setCategory] = useState(existing?.category ?? CATEGORIES[0]);
  const [readingMinutes, setReadingMinutes] = useState(existing?.reading_minutes ?? 5);
  const [keywords, setKeywords] = useState((existing?.keywords ?? []).join("\n"));
  const [takeaways, setTakeaways] = useState((existing?.takeaways ?? []).join("\n"));
  const [related, setRelated] = useState(relatedToText(existing?.related ?? []));
  const [faq, setFaq] = useState(faqToText(existing?.faq ?? []));
  const [sections, setSections] = useState<BlogSection[]>((existing?.sections as BlogSection[] | undefined) ?? []);
  const [jsonMode, setJsonMode] = useState(false);
  const [sectionsJson, setSectionsJson] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  function toggleJson() {
    if (!jsonMode) {
      setSectionsJson(JSON.stringify(sections, null, 2));
      setJsonError(null);
      setJsonMode(true);
      return;
    }
    try {
      const parsed = JSON.parse(sectionsJson);
      if (!Array.isArray(parsed)) throw new Error("not an array");
      setSections(parsed as BlogSection[]);
      setJsonError(null);
      setJsonMode(false);
    } catch {
      setJsonError("That JSON isn't a valid sections array - fix it before switching back.");
    }
  }

  function buildInput(): BlogPostInput | null {
    if (jsonMode) {
      setError("Switch back from JSON mode before saving.");
      return null;
    }
    return {
      slug,
      title,
      description,
      inShort,
      category,
      readingMinutes: Number(readingMinutes) || 5,
      keywords: keywords.split("\n").map((k) => k.trim()).filter(Boolean),
      takeaways: takeaways.split("\n").map((k) => k.trim()).filter(Boolean),
      related: textToRelated(related),
      faq: textToFaq(faq),
      sections,
    };
  }

  function handleSave() {
    setError(null);
    const input = buildInput();
    if (!input) return;
    startTransition(async () => {
      const res = existing ? await updateBlogPost(existing.id, input) : await createBlogPost(input);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(existing ? `${adminBase}/content/blog/${existing.id}` : `${adminBase}/content/blog/${res.id}`);
      router.refresh();
    });
  }

  function handlePublishToggle() {
    if (!existing) return;
    setError(null);
    startTransition(async () => {
      const res = await setBlogPostStatus(existing.id, existing.slug, existing.status === "published" ? "draft" : "published");
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  function handleDelete() {
    if (!existing) return;
    startTransition(async () => {
      const res = await deleteBlogPost(existing.id, existing.slug);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(`${adminBase}/content/blog`);
    });
  }

  return (
    <div className="space-y-5">
      {existing && (
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusPill tone={existing.status === "published" ? "green" : "gray"}>{existing.status}</StatusPill>
          <button
            type="button"
            onClick={handlePublishToggle}
            disabled={pending}
            className="h-8 inline-flex items-center rounded-lg border border-line bg-paper px-3 text-[12.5px] font-medium text-text hover:bg-canvas disabled:opacity-50"
          >
            {existing.status === "published" ? "Unpublish" : "Publish"}
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            disabled={pending}
            className="h-8 inline-flex items-center rounded-lg border border-line px-3 text-[12.5px] font-medium text-red enabled:hover:border-red enabled:hover:bg-red-wash"
          >
            Delete
          </button>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="rounded-xl border border-red/30 bg-red-wash p-4">
          <p className="text-[13.5px] text-text">Delete &quot;{existing?.title}&quot;? This can&apos;t be undone.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={handleDelete} className="h-8 rounded-lg bg-red px-3 text-[12.5px] font-medium text-white hover:opacity-90">
              Confirm delete
            </button>
            <button type="button" onClick={() => setShowDeleteConfirm(false)} className="h-8 rounded-lg border border-line px-3 text-[12.5px] text-text">
              Cancel
            </button>
          </div>
        </div>
      )}

      <Panel title="Basics" subtitle="How the post is identified and listed.">
      <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Slug</label>
          <input value={slug} onChange={(e) => setSlug(e.target.value)} className={`${inputClass} mt-1.5`} placeholder="my-post-slug" />
        </div>
        <div>
          <label className={labelClass}>Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputClass} mt-1.5`}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={labelClass}>Title (aim for 60 chars or fewer)</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputClass} mt-1.5`} />
        <p className={`mt-1 text-[12px] ${title.length > 60 ? "text-red" : "text-text-muted"}`}>
          {title.length} / 60{title.length > 60 ? " - search results will cut this off; shorten it if you can." : ""}
        </p>
      </div>

      <div>
        <label className={labelClass}>Meta description (under 160 chars)</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={`${inputClass} mt-1.5`} />
      </div>

      <div>
        <label className={labelClass}>&quot;In short&quot; summary</label>
        <textarea value={inShort} onChange={(e) => setInShort(e.target.value)} rows={2} className={`${inputClass} mt-1.5`} />
      </div>

      <div>
        <label className={labelClass}>Reading minutes</label>
        <input
          type="number"
          value={readingMinutes}
          onChange={(e) => setReadingMinutes(Number(e.target.value))}
          className={`${inputClass} mt-1.5 w-32`}
        />
      </div>
      </div>
      </Panel>

      <Panel title="Summary and metadata" subtitle="What assistants, search engines and readers see first.">
      <div className="space-y-4">

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Keywords (one per line)</label>
          <textarea value={keywords} onChange={(e) => setKeywords(e.target.value)} rows={4} className={`${inputClass} mt-1.5`} />
        </div>
        <div>
          <label className={labelClass}>Takeaways (one per line)</label>
          <textarea value={takeaways} onChange={(e) => setTakeaways(e.target.value)} rows={4} className={`${inputClass} mt-1.5`} />
        </div>
      </div>

      <div>
        <label className={labelClass}>Related links (one per line: Label | /href)</label>
        <textarea value={related} onChange={(e) => setRelated(e.target.value)} rows={3} className={`${inputClass} mt-1.5 font-mono text-[12.5px]`} />
      </div>

      <div>
        <label className={labelClass}>FAQ (question line, then answer line, blank line between entries)</label>
        <textarea value={faq} onChange={(e) => setFaq(e.target.value)} rows={6} className={`${inputClass} mt-1.5`} />
      </div>

      </div>
      </Panel>

      <Panel title="Sections" subtitle="The body of the post.">
      <div>
        <div className="flex items-center justify-between">
          <label className={labelClass}>Sections</label>
          <button type="button" onClick={toggleJson} className="text-[12px] font-medium text-text-muted underline underline-offset-4 hover:text-text">
            {jsonMode ? "Back to form" : "Edit as JSON (advanced)"}
          </button>
        </div>
        <div className="mt-2">
          {jsonMode ? (
            <>
              <textarea value={sectionsJson} onChange={(e) => setSectionsJson(e.target.value)} rows={18} className={`${inputClass} font-mono text-[12px]`} spellCheck={false} />
              {jsonError && <p className="mt-1.5 text-[12.5px] text-red">{jsonError}</p>}
            </>
          ) : (
            <SectionsEditor sections={sections} onChange={setSections} />
          )}
        </div>
      </div>
      </Panel>

      {error && <p className="rounded-lg bg-red-wash px-3 py-2 text-[13px] text-red">{error}</p>}

      <button
        type="button"
        onClick={handleSave}
        disabled={pending}
        className="sticky bottom-4 z-10 h-10 inline-flex items-center rounded-lg bg-text px-5 text-[13.5px] font-medium text-paper shadow-lg hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Saving…" : existing ? "Save changes" : "Create post"}
      </button>

      <Panel title="Preview" subtitle="Same renderer as the live page.">
        <h2 className="text-[24px] leading-tight font-bold tracking-tight text-text">{title || "Untitled"}</h2>
        {description && <p className="mt-1 text-[13px] text-text-muted">{description}</p>}
        {inShort && (
          <div className="mt-5 rounded-2xl border border-line bg-canvas/50 p-4">
            <p className="text-[10.5px] font-semibold tracking-[0.14em] text-text-faint uppercase">In short</p>
            <p className="mt-2 text-[14.5px] leading-relaxed text-text">{inShort}</p>
          </div>
        )}
        <div className="mt-7 space-y-8">
          {sections
            .filter((sec) => sec.heading.trim() || sec.answer.trim())
            .map((sec, i) => (
              <BlogSectionView key={i} section={sec} accent="var(--color-engine-gemini)" />
            ))}
          {sections.length === 0 && <p className="text-[13px] text-text-muted">No sections yet.</p>}
        </div>
      </Panel>
    </div>
  );
}
