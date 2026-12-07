import { createServiceClient } from "@/server/supabase/service";
import { PROMPT_TEMPLATES, type PromptTemplate } from "@/lib/prompts/templates";

/**
 * The live template library: active rows from `prompt_templates`, falling back
 * to the built-in list if the table is empty or unreachable so onboarding and
 * the Prompts page never break.
 */
export async function loadTemplates(): Promise<PromptTemplate[]> {
  try {
    const { data, error } = await createServiceClient()
      .from("prompt_templates")
      .select("id, category, text")
      .eq("active", true)
      .order("sort")
      .order("id");
    if (error || !data || data.length === 0) return PROMPT_TEMPLATES;
    return data as PromptTemplate[];
  } catch {
    return PROMPT_TEMPLATES;
  }
}
