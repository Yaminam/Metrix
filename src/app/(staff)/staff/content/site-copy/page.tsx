import { createServiceClient } from "@/server/supabase/service";
import { SITE_CONTENT_FIELDS } from "@/lib/site-content/registry";
import { PageHeader, StatusPill } from "@/features/staff/components/ui";
import { SiteCopyField } from "./site-copy-field";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Site Copy - Staff",
  robots: { index: false, follow: false },
};

export default async function StaffSiteCopyPage() {
  await requireStaffPage();
  const supabase = createServiceClient();
  const { data: rows } = await supabase.from("site_content").select("key, value");
  const valueByKey = new Map((rows ?? []).map((r) => [r.key, r.value]));

  const overriddenCount = SITE_CONTENT_FIELDS.filter((f) => valueByKey.has(f.key)).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Site Copy"
        description="Narrow scope by design: hero, pricing heading, primary CTA and FAQ. Every field falls back to its current hardcoded value when unset, so a blank edit can never blank out the live site."
        meta={
          <>
            <StatusPill tone="green">{overriddenCount} overridden</StatusPill>
            <StatusPill tone="gray">{SITE_CONTENT_FIELDS.length - overriddenCount} default</StatusPill>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-2">
        {SITE_CONTENT_FIELDS.map((field) => {
          const override = valueByKey.get(field.key);
          return (
            <SiteCopyField
              key={field.key}
              fieldKey={field.key}
              label={field.label}
              description={field.description}
              fallback={field.fallback}
              currentValue={override ?? field.fallback}
              isOverridden={override !== undefined}
              multiline={field.multiline}
            />
          );
        })}
      </div>
    </div>
  );
}
