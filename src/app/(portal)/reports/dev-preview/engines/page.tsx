"use client";

// TEMPORARY design preview (development only): renders the engine cards with sample props so they
// can be screenshotted without signing in. Remove before shipping.
import { notFound, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { EnginesView } from "@/features/dashboard/components/engines-view";
import { ENGINE_MODELS } from "@/lib/engines/model-tiers";
import type { EngineId } from "@/config/engines";

// Real model ids from the engine config, so the preview never shows invented names.
const row = (id: EngineId, displayName: string, enabled = true) => ({
  id, displayName, colorVar: `var(--color-engine-${id})`, enabled, locked: false, model: ENGINE_MODELS[id].latest.model,
});

function Preview() {
  const q = useSearchParams();
  return (
    <div className={q.get("dark") === "1" ? "dark" : ""}>
      <div className="workspace-ui app-atmosphere min-h-screen bg-canvas p-8 text-text">
        <div className="mx-auto max-w-[1180px]">
          <EnginesView
            orgId="x"
            projectId="y"
            plan="advanced"
            planTier="latest"
            searchOn={false}
            maxEngines={5}
            engines={[
              row("chatgpt", "ChatGPT"),
              row("gemini", "Gemini"),
              row("claude", "Claude"),
              row("perplexity", "Perplexity", false),
              row("grok", "Grok"),
            ]}
          />
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}
