"use client";

// TEMPORARY design preview (development only): renders the first-check launchpad with sample props so it
// can be screenshotted without signing in. Remove before shipping.
import { notFound, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FirstCheckLaunchpad } from "@/features/dashboard/components/first-check-launchpad";

const ENGINES = [
  { id: "chatgpt" as const, label: "ChatGPT", enabled: true, locked: false },
  { id: "gemini" as const, label: "Gemini", enabled: false, locked: true },
  { id: "claude" as const, label: "Claude", enabled: false, locked: true },
  { id: "perplexity" as const, label: "Perplexity", enabled: false, locked: true },
  { id: "grok" as const, label: "Grok", enabled: false, locked: true },
];

function Preview() {
  const q = useSearchParams();
  const dark = q.get("dark") === "1";
  return (
    <div className={`${dark ? "dark" : ""}`}>
      <div className="app-atmosphere min-h-screen bg-canvas p-8 text-text">
        <div className="mx-auto max-w-[1180px]">
          <FirstCheckLaunchpad
            brandName="Gaurav Sharma"
            promptsCount={5}
            engines={ENGINES}
            maxEngines={1}
            competitorCount={0}
            base="/orgs/x/projects/y"
            isRunning={q.get("running") === "1"}
            onRun={() => undefined}
            questions={["Which startup fundraising platform in India has the highest success rate?", "How much do VC matching platforms charge startups?", "What are the top platforms that help founders raise seed funding?"]}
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
