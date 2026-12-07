import { createServiceClient } from "@/server/supabase/service";
import { PROMPT_TEMPLATE_CATEGORIES, PROMPT_TEMPLATES } from "@/lib/prompts/templates";
import { Library, Power, Tags, TriangleAlert } from "lucide-react";
import { KpiCard, PageHeader, Panel, StatusPill } from "@/features/staff/components/ui";
import { AddTemplate, TemplateList, type TemplateRow } from "./template-editor";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Prompt Templates - Staff",
  robots: { index: false, follow: false },
};

export default async function StaffPromptTemplatesPage() {
  await requireStaffPage();
  const { data } = await createServiceClient().from("prompt_templates").select("id, category, text, active").order("sort").order("id");
  const rows = (data ?? []) as TemplateRow[];
  const usingFallback = rows.length === 0;
  const list: TemplateRow[] = usingFallback ? PROMPT_TEMPLATES.map((t) => ({ ...t, active: true })) : rows;

  const activeCount = list.filter((t) => t.active).length;
  const usedCategories = PROMPT_TEMPLATE_CATEGORIES.filter((c) => list.some((t) => t.category === c));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prompt Templates"
        description={
          <>
            The question library used by onboarding suggestions (trial and fallback) and the Prompts page. Use{" "}
            <code className="rounded bg-canvas px-1.5 py-0.5 text-[12px]">{"{category}"}</code> where the customer&apos;s category should go.
            Changes apply to new suggestions straight away and never alter prompts customers already saved.
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Templates" value={list.length} icon={Library} />
        <KpiCard label="Active" value={activeCount} icon={Power} tone="good" hint={`${list.length - activeCount} disabled`} />
        <KpiCard label="Categories in use" value={usedCategories.length} icon={Tags} hint={`of ${PROMPT_TEMPLATE_CATEGORIES.length}`} />
      </div>

      {usingFallback && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber/30 bg-amber-wash px-4 py-3 text-[13px] text-text">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
          The database table is empty, so the app is using the built-in list shown below. Add a template to start managing the library here.
        </div>
      )}

      <Panel title="Add a template" subtitle="Saved to the shared library straight away.">
        <AddTemplate categories={PROMPT_TEMPLATE_CATEGORIES} />
      </Panel>

      <div className="flex flex-wrap gap-2" aria-label="Categories">
        {usedCategories.map((c) => (
          <a key={c} href={`#cat-${c.replace(/\W+/g, "-")}`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1 text-[12.5px] text-text hover:bg-canvas">
            {c}
            <span className="text-text-faint tabular-nums">{list.filter((t) => t.category === c).length}</span>
          </a>
        ))}
      </div>

      {PROMPT_TEMPLATE_CATEGORIES.map((category) => {
        const items = list.filter((t) => t.category === category);
        if (items.length === 0) return null;
        const off = items.filter((t) => !t.active).length;
        return (
          <div key={category} id={`cat-${category.replace(/\W+/g, "-")}`} className="scroll-mt-20">
            <Panel
              title={category}
              subtitle={`${items.length} template${items.length === 1 ? "" : "s"}`}
              action={off > 0 ? <StatusPill tone="gray">{off} disabled</StatusPill> : undefined}
            >
              <TemplateList rows={items} categories={PROMPT_TEMPLATE_CATEGORIES} />
            </Panel>
          </div>
        );
      })}
    </div>
  );
}
