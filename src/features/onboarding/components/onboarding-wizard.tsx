"use client";

import { MAX_BRAND_PATHS, normalizePathList } from "@/lib/brand-url";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Award, BookOpen, Check, FileText, Globe, ListOrdered, LoaderCircle, Lock, MessageSquare, PenLine, Plus, Scale, Shuffle, Sparkles, Star, Swords, Tag, Target, X } from "lucide-react";
import { WizardShell, type WizardNav } from "./wizard-shell";
import { IndustryPicker, type IndustryChoice } from "./industry-picker";
import { ErrorBanner } from "@/components/ui/app-kit";
import { EngineLogo } from "@/components/brand/engine-logo";
import { ENGINE_META, MARKETED_ENGINES, PROVIDER_SOURCED_ENGINES, type EngineId } from "@/config/engines";
import {
  analyzeDomain,
  createDraftProject,
  generatePromptCandidates,
  saveSelectedPrompts,
  getEngineOptions,
  saveSelectedEngines,
} from "@/app/(workspace)/orgs/[orgId]/projects/new/actions";
import { startFirstRun } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/run-actions";
import { chooseIndexIndustry } from "@/app/(workspace)/orgs/[orgId]/projects/new/industry-actions";
import type { BrandProfileDraft, CompetitorDraft } from "@/server/onboarding/draft";
import { INTENT_LABELS } from "@/lib/prompts/labels";
import type { OnboardingCandidate } from "@/lib/prompts/onboarding-plan";
import { COUNTRY_OPTIONS, TIMEZONE_OPTIONS, defaultTimezoneForCountry } from "@/config/countries";
import {
  FINISH_LABEL,
  addAlias as addAliasToList,
  addCustomPrompt as addCustomToSet,
  canAdvance,
  chosenCandidates,
  createRequestGate,
  defaultEngines,
  initialStep,
  looksLikeDomain,
  needsReanalysis,
  normalizeDomainInput,
  preselect,
  previousStep,
  profileSnapshot,
  stepNumber,
  suggestionsAreStale,
  toggleEngine as toggleEngineChoice,
  toggleSelection,
  type WizardStep,
} from "@/lib/onboarding/flow";

type Step = WizardStep;

/** A question in the prompt step. Your own questions have no category, topic, persona or intent. */
type Candidate = Pick<OnboardingCandidate, "text" | "category"> & Partial<Pick<OnboardingCandidate, "topic" | "persona" | "intent">>;

const LANGUAGE_OPTIONS = [
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "it", label: "Italian" },
  { code: "nl", label: "Dutch" },
  { code: "hi", label: "Hindi" },
  { code: "ja", label: "Japanese" },
  { code: "zh", label: "Chinese" },
  { code: "ar", label: "Arabic" },
  { code: "ru", label: "Russian" },
];

type EngineOption = {
  id: string;
  label: string;
  colorVar: string;
  model: string;
  upgradedModel: string;
  locked: boolean;
};

const EASE = [0.16, 1, 0.3, 1] as const;

function StepFade({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.35, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

type ResumeProject = {
  id: string;
  brandName: string;
  domain: string | null;
  country: string;
  language: string;
  timezone: string;
  category: string | null;
  description: string | null;
  aliases: string[];
  brandPaths: string[];
  resumeStep: "prompts" | "engines";
};

export function OnboardingWizard({
  orgId,
  plan: initialPlan,
  resumeProject,
  atLimit,
  maxProjects,
  singleBrand,
  firstBrand = false,
}: {
  orgId: string;
  plan: string;
  resumeProject?: ResumeProject;
  atLimit: boolean;
  maxProjects: number;
  singleBrand: { id: string; brandName: string } | null;
  /** The account's first brand: ask whether to run the first check straight away. */
  firstBrand?: boolean;
}) {
  const router = useRouter();
  // Every server action below causes Next to re-render the server page and
  // pass fresh atLimit/resumeProject props (see page.tsx for why) - once
  // this wizard has already let someone in, a later recompute (e.g. right
  // after saving engines pushes them "at limit") must never yank them back
  // out mid-flow. useState's initializer runs once, on mount, and ignores
  // later prop changes - reading that frozen value during render (unlike a
  // ref) is what makes that impossible without breaking React's rules.
  const [blocked] = useState(atLimit);
  const [step, setStep] = useState<Step>(initialStep(resumeProject?.resumeStep));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only asked on the account's first brand; later brands always start their first check.
  const [runFirstCheck, setRunFirstCheck] = useState(true);
  const [askFirstCheck] = useState(firstBrand);
  // Set the moment an action starts. `busy` only updates on the next render, so without
  // this a second click or Enter in the same tick could start the action twice.
  const inFlight = useRef(false);

  // A resumed setup already has its domain, so Back to this step shows it instead of an empty box.
  const [domainInput, setDomainInput] = useState(resumeProject?.domain ?? "");
  const [domain, setDomain] = useState(resumeProject?.domain ?? "");
  // Pages of the site that are this brand ("/caprese"); empty when the brand is the whole site.
  const [brandPaths, setBrandPaths] = useState<string[]>(resumeProject?.brandPaths ?? []);
  const [pathInput, setPathInput] = useState("");
  const [industry, setIndustry] = useState<IndustryChoice | null>(null);
  const [profile, setProfile] = useState<BrandProfileDraft>(
    resumeProject
      ? {
          companyName: resumeProject.brandName,
          category: resumeProject.category ?? "",
          description: resumeProject.description ?? "",
          country: resumeProject.country,
          language: resumeProject.language,
          timezone: resumeProject.timezone,
          aliases: resumeProject.aliases,
        }
      : {
          companyName: "",
          category: "",
          description: "",
          country: "IN",
          language: "en",
          timezone: defaultTimezoneForCountry("IN"),
          aliases: [],
        },
  );
  const [aiGenerated, setAiGenerated] = useState(true);
  const [aliasInput, setAliasInput] = useState("");
  const [competitors, setCompetitors] = useState<CompetitorDraft[]>([]);
  const [competitorsEdited, setCompetitorsEdited] = useState(false);

  const [projectId, setProjectId] = useState<string | null>(resumeProject?.id ?? null);
  const [plan] = useState(initialPlan);

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedPrompts, setSelectedPrompts] = useState<Set<string>>(new Set());
  const [maxSelectablePrompts, setMaxSelectablePrompts] = useState(5);
  const [promptsLoading, setPromptsLoading] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [promptsAttempt, setPromptsAttempt] = useState(0);
  // Only the newest suggestion request may write its result (see createRequestGate).
  const [promptsGate] = useState(createRequestGate);

  const [engineOptions, setEngineOptions] = useState<EngineOption[]>([]);
  const [maxEngines, setMaxEngines] = useState(1);
  const [selectedEngines, setSelectedEngines] = useState<Set<string>>(new Set());
  const [enginesLoading, setEnginesLoading] = useState(false);
  const [enginesAttempt, setEnginesAttempt] = useState(0);

  const hasLoadedPrompts = useRef(false);
  const hasLoadedEngines = useRef(false);
  // Last profile saved to the server, so a revisit via Back can tell whether it changed.
  const savedProfileRef = useRef<string | null>(resumeProject ? profileSnapshot(profile) : null);

  // Pre-fill the domain typed on the landing page (stored under
  // "vos:pending-domain"). Only on a fresh start, read once after mount so the
  // server and first client render match.
  const hasReadPendingDomain = useRef(false);
  useEffect(() => {
    if (hasReadPendingDomain.current || resumeProject) return;
    hasReadPendingDomain.current = true;
    try {
      const pending = window.localStorage.getItem("vos:pending-domain");
      if (pending) {
        window.localStorage.removeItem("vos:pending-domain");
        const value = pending.trim();
        // Deferred to a microtask so the effect body itself doesn't set state.
        if (value) queueMicrotask(() => setDomainInput((current) => (current.trim() ? current : value)));
      }
    } catch {
      // Storage can be unavailable (private mode, blocked site data).
    }
  }, [resumeProject]);

  // ── Domain ────────────────────────────────────────────────────────────
  async function handleDomainContinue() {
    if (inFlight.current) return;
    // Back to this step and Continue with the same domain: keep the profile as edited
    // instead of reading the homepage again (an AI call that would overwrite the edits).
    if (!needsReanalysis(domainInput, `${domain}${brandPaths[0] ?? ""}`, Boolean(profile.companyName.trim()))) {
      setError(null);
      setStep("profile");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    let res: Awaited<ReturnType<typeof analyzeDomain>>;
    try {
      res = await analyzeDomain(orgId, domainInput);
    } catch {
      setError("Something went wrong. Please try again.");
      return;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDomain(res.domain);
    setBrandPaths(res.paths);
    setProfile(res.profile);
    setCompetitors(res.competitors);
    setAiGenerated(res.aiGenerated);
    // A brand already exists for the old domain: the list shown now is the truth (even an
    // empty one), so it replaces the competitors saved for the old domain.
    if (projectId) setCompetitorsEdited(true);
    setStep("profile");
  }

  // ── Profile ──────────────────────────────────────────────────────────
  function addAlias() {
    const next = addAliasToList(profile.aliases, aliasInput);
    if (next === profile.aliases) return;
    setProfile((p) => ({ ...p, aliases: addAliasToList(p.aliases, aliasInput) }));
    setAliasInput("");
  }

  function addBrandPath() {
    const next = normalizePathList([...brandPaths, pathInput]);
    setPathInput("");
    if (next.length) setBrandPaths(next);
  }

  async function handleProfileContinue() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    // Passing the existing id makes a revisit (via Back) update the brand
    // rather than create a duplicate.
    let res: Awaited<ReturnType<typeof createDraftProject>>;
    try {
      res = await createDraftProject(orgId, domain, profile, competitors, projectId ?? undefined, competitorsEdited, brandPaths);
    } catch {
      setError("Something went wrong. Please try again.");
      return;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    if (!res.ok) {
      setError(res.error);
      return;
    }
    // Prompt suggestions are drafted from the saved profile. If the user came
    // back and changed it, draft them again instead of keeping stale ones - and
    // drop any request still in flight for the old profile.
    if (suggestionsAreStale(savedProfileRef.current, profile)) {
      promptsGate.invalidate();
      hasLoadedPrompts.current = false;
      setPromptsLoading(false);
      setCandidates([]);
      setSelectedPrompts(new Set());
    }
    savedProfileRef.current = profileSnapshot(profile);
    // Brand Index industry: best effort, never blocks onboarding (see industry-actions.ts).
    await chooseIndexIndustry(orgId, res.projectId, industry).catch(() => null);
    setProjectId(res.projectId);
    setStep("prompts");
  }

  // ── Prompts ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (step !== "prompts" || hasLoadedPrompts.current || !projectId) return;
    hasLoadedPrompts.current = true;
    const requestId = promptsGate.next();
    setPromptsLoading(true);
    generatePromptCandidates(orgId, projectId)
      .then((res) => {
        if (!promptsGate.isLatest(requestId)) return;
        if (!res.ok) {
          // Allow a retry (Try again, or Back then Continue) instead of staying stuck.
          hasLoadedPrompts.current = false;
          setError(res.error);
          return;
        }
        setCandidates(res.candidates as Candidate[]);
        setMaxSelectablePrompts(res.maxSelectable);
        setSelectedPrompts(preselect(res.candidates, res.maxSelectable));
      })
      .catch(() => {
        if (!promptsGate.isLatest(requestId)) return;
        hasLoadedPrompts.current = false;
        setError("Something went wrong. Please try again.");
      })
      .finally(() => {
        if (promptsGate.isLatest(requestId)) setPromptsLoading(false);
      });
  }, [step, projectId, orgId, promptsAttempt, promptsGate]);

  function retryPrompts() {
    hasLoadedPrompts.current = false;
    setError(null);
    setPromptsAttempt((n) => n + 1);
  }

  function togglePrompt(text: string) {
    setSelectedPrompts((prev) => toggleSelection(prev, text, maxSelectablePrompts));
  }

  function addCustomPrompt() {
    const res = addCustomToSet(candidates, selectedPrompts, customPrompt, maxSelectablePrompts, (text) => ({ text, category: "" }));
    if (!res.ok) return;
    setCandidates(res.candidates);
    setSelectedPrompts(res.selected);
    setCustomPrompt("");
  }

  async function handlePromptsContinue() {
    if (!projectId || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const chosen = chosenCandidates(candidates, selectedPrompts).map((c) => ({
      text: c.text,
      category: c.category || null,
      topic: c.topic ?? null,
      persona: c.persona ?? null,
      intent: c.intent ?? null,
    }));
    let res: Awaited<ReturnType<typeof saveSelectedPrompts>>;
    try {
      res = await saveSelectedPrompts(orgId, projectId, chosen);
    } catch {
      setError("Something went wrong. Please try again.");
      return;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setStep("engines");
  }

  // ── Engines ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (step !== "engines" || hasLoadedEngines.current) return;
    hasLoadedEngines.current = true;
    setEnginesLoading(true);
    getEngineOptions(orgId)
      .then((res) => {
        setEngineOptions(res.engines);
        setMaxEngines(res.maxEngines);
        setSelectedEngines(defaultEngines(res.engines, res.maxEngines));
      })
      .catch(() => {
        // Allow a retry (Try again, or Back then Continue) instead of staying stuck.
        hasLoadedEngines.current = false;
        setError("Something went wrong. Please try again.");
      })
      .finally(() => {
        setEnginesLoading(false);
      });
  }, [step, orgId, enginesAttempt]);

  function retryEngines() {
    hasLoadedEngines.current = false;
    setError(null);
    setEnginesAttempt((n) => n + 1);
  }

  function toggleEngineSelection(id: string, locked: boolean) {
    setSelectedEngines((prev) => toggleEngineChoice(prev, id, locked, maxEngines));
  }

  async function handleEnginesContinue() {
    if (!projectId || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    let res: Awaited<ReturnType<typeof saveSelectedEngines>>;
    try {
      res = await saveSelectedEngines(orgId, projectId, Array.from(selectedEngines));
    } catch {
      inFlight.current = false;
      setBusy(false);
      setError("Something went wrong. Please try again.");
      return;
    }
    if (!res.ok) {
      inFlight.current = false;
      setBusy(false);
      setError(res.error);
      return;
    }
    // Setup is done: start the first check (unless the customer chose to run it later) so the overview
    // opens on their own answers (its progress panel picks the active run up). A refusal is not an error
    // here; the overview still offers "Run first check". Stay busy while the page changes, so the button
    // can't be pressed again.
    if (!askFirstCheck || runFirstCheck) {
      try {
        await startFirstRun(orgId, projectId);
      } catch {
        // Ignored: the brand is saved and the customer can start the run from the overview.
      }
    }
    router.push(`/orgs/${orgId}/projects/${projectId}`);
  }

  if (blocked) {
    const primaryHref = singleBrand ? `/orgs/${orgId}/projects/${singleBrand.id}` : `/orgs/${orgId}`;
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4 sm:px-6">
        <div className="max-w-sm text-center">
          <h1 className="text-lg font-semibold text-text">You&apos;ve reached your brand limit</h1>
          <p className="mt-2 text-sm text-text-muted">
            Your {initialPlan} plan allows up to {maxProjects} brand(s). Upgrade to track more.
          </p>
          <Link
            href={primaryHref}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink-2"
          >
            {singleBrand ? `Go to ${singleBrand.brandName}` : "Back to brands"}
          </Link>
          {singleBrand && (
            <Link href={`/orgs/${orgId}`} className="mt-3 block text-xs text-text-faint hover:text-text">
              Back to brands
            </Link>
          )}
        </div>
      </div>
    );
  }

  // Stepper Back/Next. Going back is safe on every step: continuing from Profile
  // updates the draft brand once it exists, and saving prompts replaces the ones
  // saved earlier in onboarding, so revisiting a step never creates duplicates.
  function goBack(to: Step) {
    setError(null);
    setStep(to);
  }

  const canNext = canAdvance({
    step,
    domainInput,
    companyName: profile.companyName,
    promptsLoading,
    selectedPrompts: selectedPrompts.size,
    enginesLoading,
    selectedEngines: selectedEngines.size,
  });
  const back = previousStep(step);
  const nav: WizardNav = {
    current: stepNumber(step),
    canNext,
    onNext:
      step === "domain"
        ? handleDomainContinue
        : step === "profile"
          ? handleProfileContinue
          : step === "prompts"
            ? handlePromptsContinue
            : handleEnginesContinue,
    onBack: back ? () => goBack(back) : undefined,
    nextLabel: step === "engines" ? (askFirstCheck && runFirstCheck ? "Finish and run first check" : FINISH_LABEL) : undefined,
  };

  return (
    <WizardShell orgId={orgId} nav={nav} busy={busy} wide={step === "profile" || step === "prompts"}>
      {resumeProject && (step === "prompts" || step === "engines") && (
        <div className="mb-6 flex items-center gap-2 text-sm text-text-muted">
          <Check className="h-4 w-4 shrink-0 text-text" strokeWidth={2.5} />
          Continuing setup for <span className="font-medium text-text">{resumeProject.brandName}</span>. Your brand and domain are saved.
        </div>
      )}
      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === "domain" && (
          <StepFade key="domain">
            <DomainStep
              value={domainInput}
              onChange={setDomainInput}
              onContinue={handleDomainContinue}
              busy={busy}
            />
          </StepFade>
        )}

        {step === "profile" && (
          <StepFade key="profile">
            <ProfileStep
              domain={domain}
              profile={profile}
              setProfile={setProfile}
              aiGenerated={aiGenerated}
              aliasInput={aliasInput}
              setAliasInput={setAliasInput}
              addAlias={addAlias}
              brandPaths={brandPaths}
              onBrandPathsChange={setBrandPaths}
              pathInput={pathInput}
              setPathInput={setPathInput}
              addBrandPath={addBrandPath}
              competitors={competitors}
              onCompetitorsChange={(next) => {
                setCompetitors(next);
                setCompetitorsEdited(true);
              }}
              onIndustryChange={setIndustry}
              onSubmit={() => {
                if (!busy && nav.canNext) nav.onNext();
              }}
            />
          </StepFade>
        )}

        {step === "prompts" && (
          <StepFade key="prompts">
            <PromptsStep
              loading={promptsLoading}
              companyName={profile.companyName}
              candidates={candidates}
              selected={selectedPrompts}
              onToggle={togglePrompt}
              maxSelectable={maxSelectablePrompts}
              customPrompt={customPrompt}
              setCustomPrompt={setCustomPrompt}
              onAddCustom={addCustomPrompt}
              onRetry={retryPrompts}
            />
          </StepFade>
        )}

        {step === "engines" && (
          <StepFade key="engines">
            <EnginesStep
              loading={enginesLoading}
              plan={plan}
              engines={engineOptions}
              selected={selectedEngines}
              maxEngines={maxEngines}
              onToggle={toggleEngineSelection}
              onRetry={retryEngines}
            />
            {askFirstCheck && !enginesLoading && <FirstCheckChoice value={runFirstCheck} onChange={setRunFirstCheck} />}
          </StepFade>
        )}

      </AnimatePresence>
    </WizardShell>
  );
}

// ── Step bodies ────────────────────────────────────────────────────────

/** Account's first brand only: start the first check when setup finishes, or leave it for later. */
function FirstCheckChoice({ value, onChange }: { value: boolean; onChange: (run: boolean) => void }) {
  const options = [
    { run: true, title: "Run my first check now", detail: "Ask your chosen AI assistants your prompts as soon as setup finishes. You'll see which ones are running. Results appear on the overview in a few minutes." },
    { run: false, title: "I'll run it later", detail: "Finish setup without using any credits. Start the first check from the overview whenever you're ready." },
  ];
  return (
    <fieldset className="mt-8">
      <legend className="text-sm font-semibold text-text">Your first check</legend>
      <p className="mt-1 text-[13px] text-text-muted">A check uses credits from your plan. Choose when to run the first one.</p>
      <div role="radiogroup" className="mt-3 grid gap-3 sm:grid-cols-2">
        {options.map((o) => {
          const selected = value === o.run;
          return (
            <button
              key={String(o.run)}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(o.run)}
              className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-[border-color,box-shadow,background-color] ${
                selected ? "border-text bg-paper shadow-[0_8px_24px_-16px_rgba(23,26,31,0.45)]" : "border-line bg-paper/60 hover:border-text-faint"
              }`}
            >
              <span aria-hidden className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${selected ? "border-text" : "border-text-faint"}`}>
                {selected && <span className="h-2 w-2 rounded-full bg-text" />}
              </span>
              <span>
                <span className="block text-[14px] font-medium text-text">{o.title}</span>
                <span className="mt-1 block text-[12.5px] leading-relaxed text-text-muted">{o.detail}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const fieldClass =
  "h-10 w-full rounded-lg border border-line bg-paper px-3 text-sm text-text transition-[border-color,box-shadow] placeholder:text-text-faint hover:border-text-faint/60 focus:border-signal focus:shadow-[0_0_0_3px_var(--color-signal-wash)] focus:outline-none";

function StepHeader({
  title,
  description,
  aside,
  focus = false,
}: {
  title: string;
  description: React.ReactNode;
  aside?: React.ReactNode;
  /** Moves keyboard and screen-reader focus to the heading when the step appears. */
  focus?: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) headingRef.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <div className="flex items-start justify-between gap-4 sm:gap-6">
      <div className="min-w-0">
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-[28px] leading-[1.15] font-bold tracking-tight text-text outline-none sm:text-[32px]">
          {title}
        </h1>
        <p className="mt-3 max-w-lg text-base leading-relaxed text-text-muted">{description}</p>
      </div>
      {aside}
    </div>
  );
}

function Favicon({ domain, size = 32, className = "" }: { domain: string; size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote favicon, not worth next/image's overhead
    <img
      src={`https://www.google.com/s2/favicons?sz=${size * 2}&domain=${domain}`}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
      onError={(e) => {
        (e.target as HTMLImageElement).style.visibility = "hidden";
      }}
    />
  );
}

function EngineMark({ id, className }: { id: string; className: string }) {
  return id in ENGINE_META ? (
    <EngineLogo id={id as EngineId} variant="brand" className={`${className} text-text`} />
  ) : (
    <span className="h-2 w-2 rounded-full bg-text-faint" />
  );
}

const DOMAIN_EXAMPLES = ["stripe.com", "notion.so", "linear.app"];

// What the homepage read produces, shown as a checklist that lights up as the
// user types and animates while analyzeDomain runs.
const DOMAIN_OUTPUTS = [
  { icon: FileText, title: "Brand profile", body: "What you sell and who it's for", accent: "var(--color-engine-gemini)" },
  { icon: Swords, title: "Likely competitors", body: "Brands AI compares you with", accent: "var(--color-engine-claude)" },
  { icon: MessageSquare, title: "Buyer questions", body: "Drafted for you on step 3", accent: "var(--color-engine-perplexity)" },
] as const;

function DomainStep({
  value,
  onChange,
  onContinue,
  busy,
}: {
  value: string;
  onChange: (v: string) => void;
  onContinue: () => void;
  busy: boolean;
}) {
  const host = normalizeDomainInput(value);
  const looksValid = looksLikeDomain(host);
  const status = busy ? `Reading ${host}…` : looksValid ? "Ready to read" : "Waiting for a domain";
  const statusColor = busy ? "var(--color-engine-gemini)" : looksValid ? "var(--color-chart-positive)" : "var(--color-text-faint)";

  return (
    <div>
      <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <span className="h-1.5 w-1.5 rounded-full bg-chart-positive" />
        Step 1 · Brand
      </span>
      <div className="mt-4">
        <StepHeader
          title="What's your brand's website?"
          description="We'll read your homepage to draft a brand profile and find likely competitors. You can edit all of it on the next step."
        />
      </div>

      <div className="mt-9">
        <label htmlFor="brand-domain" className="text-sm font-medium text-text">
          Website
        </label>
        <div
          className={`mt-2 flex h-14 items-center gap-3 rounded-2xl border bg-paper pr-2 pl-4 shadow-[0_10px_30px_-18px_rgba(23,26,31,0.35)] transition-[border-color,box-shadow] focus-within:shadow-[0_0_0_4px_var(--color-signal-wash),0_10px_30px_-18px_rgba(23,26,31,0.35)] ${
            looksValid ? "border-chart-positive/50" : "border-line hover:border-text-faint/60 focus-within:border-text-faint"
          }`}
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-canvas">
            {looksValid ? (
              <Favicon key={host} domain={host} size={20} className="rounded" />
            ) : (
              <Globe className="h-4 w-4 text-text-faint" />
            )}
          </span>
          <span className="hidden font-mono text-[13px] text-text-faint sm:inline">https://</span>
          <input
            id="brand-domain"
            type="text"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && value.trim() && !busy && onContinue()}
            placeholder="acme.com"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-text placeholder:text-text-faint focus:outline-none"
          />
          {looksValid && !busy && (
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-chart-positive/12 px-2.5 py-1 text-[12px] font-medium text-chart-positive sm:inline-flex">
              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              Looks good
            </span>
          )}
          <kbd className="hidden h-9 shrink-0 items-center rounded-xl border border-line bg-canvas px-2.5 font-mono text-[12px] text-text-muted sm:inline-flex">
            Enter ↵
          </kbd>
        </div>

        {value.trim() ? (
          <p className="mt-2.5 text-[13px] text-text-faint">Just the domain is fine, like acme.com. Part of a bigger site? Paste its page, like parent.com/your-brand.</p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-text-faint">Try:</span>
            {DOMAIN_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => onChange(example)}
                className="rounded-full border border-line bg-paper px-3 py-1 text-[13px] text-text-muted transition-colors hover:border-text-faint hover:text-text"
              >
                {example}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* What happens next */}
      <div className="mt-10 overflow-hidden surface-panel shadow-[0_30px_60px_-40px_rgba(23,26,31,0.4)]">
        <div className="flex items-center gap-2 border-b border-line bg-canvas/70 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="mx-auto flex max-w-[60%] items-center gap-1.5 truncate rounded-md bg-paper px-3 py-0.5 text-[12px] text-text-muted">
            {looksValid && <Favicon key={`bar-${host}`} domain={host} size={12} className="rounded-sm" />}
            {looksValid ? host : "yourbrand.com"}
          </span>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-text-faint uppercase">What we&apos;ll pull out</p>
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: statusColor }}>
              {busy ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
              )}
              {status}
            </span>
          </div>

          <ul className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {DOMAIN_OUTPUTS.map((item, i) => {
              const Icon = item.icon;
              const lit = looksValid || busy;
              return (
                <li
                  key={item.title}
                  className={`relative overflow-hidden rounded-xl border p-3.5 transition-[border-color,background-color,opacity] duration-500 ${lit ? "border-line bg-paper opacity-100" : "border-dashed border-line bg-canvas/50 opacity-70"}`}
                >
                  {busy && (
                    <span
                      aria-hidden
                      className="absolute inset-x-0 bottom-0 h-0.5 origin-left animate-query-progress"
                      style={{ backgroundColor: item.accent, animationDelay: `${i * 0.4}s` }}
                    />
                  )}
                  <span
                    className="grid h-8 w-8 place-items-center rounded-lg transition-colors duration-500"
                    style={lit ? { color: item.accent, backgroundColor: `color-mix(in srgb, ${item.accent} 14%, transparent)` } : undefined}
                  >
                    <Icon className={`h-4 w-4 ${lit ? "" : "text-text-faint"}`} />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-text">{item.title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-text-muted">{item.body}</p>
                </li>
              );
            })}
          </ul>

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <span className="flex items-center -space-x-1.5">
              {MARKETED_ENGINES.map((id) => (
                <span key={id} title={ENGINE_META[id].label} className="grid h-7 w-7 place-items-center rounded-full border border-line bg-paper">
                  <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
                </span>
              ))}
            </span>
            <p className="text-[13px] text-text-muted">Then you choose when to ask AI assistants what they say about you.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldLabel({ htmlFor, children, meta }: { htmlFor: string; children: React.ReactNode; meta?: string }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-text">
        {children}
      </label>
      {meta && <span className="text-xs text-text-faint tabular-nums">{meta}</span>}
    </div>
  );
}

const MAX_COMPETITORS = 20;

// "https://www.Rival.com/pricing?x=1" -> "rival.com"; null when it isn't a domain.
function normalizeCompetitorDomain(raw: string) {
  const host = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#\s]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

const CATEGORY_SUGGESTIONS = ["SaaS software", "E-commerce store", "Marketing agency", "Fintech", "Consumer app", "Professional services"];

// "US" -> 🇺🇸; anything that isn't a two-letter code gets no flag.
function flagEmoji(code: string) {
  return /^[A-Za-z]{2}$/.test(code)
    ? String.fromCodePoint(...code.toUpperCase().split("").map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65))
    : "";
}

function ProfileSection({
  title,
  hint,
  meta,
  children,
}: {
  title: string;
  hint?: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="surface-panel p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-text">{title}</h2>
          {hint && <p className="mt-0.5 text-[13px] leading-relaxed text-text-muted">{hint}</p>}
        </div>
        {meta}
      </div>
      {children}
    </section>
  );
}

function ProfileStep({
  domain,
  profile,
  setProfile,
  aiGenerated,
  aliasInput,
  setAliasInput,
  addAlias,
  brandPaths,
  onBrandPathsChange,
  pathInput,
  setPathInput,
  addBrandPath,
  competitors,
  onCompetitorsChange,
  onIndustryChange,
  onSubmit,
}: {
  domain: string;
  profile: BrandProfileDraft;
  setProfile: React.Dispatch<React.SetStateAction<BrandProfileDraft>>;
  aiGenerated: boolean;
  aliasInput: string;
  setAliasInput: (v: string) => void;
  addAlias: () => void;
  brandPaths: string[];
  onBrandPathsChange: (next: string[]) => void;
  pathInput: string;
  setPathInput: (v: string) => void;
  addBrandPath: () => void;
  competitors: CompetitorDraft[];
  onCompetitorsChange: (next: CompetitorDraft[]) => void;
  /** The Brand Index industry picked (or suggested), saved with the step. */
  onIndustryChange: (choice: IndustryChoice | null) => void;
  /** Enter in the name/category fields: same as Continue (caller checks canNext/busy). */
  onSubmit?: () => void;
}) {
  function submitOnEnter(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.nativeEvent.isComposing && onSubmit) {
      e.preventDefault();
      onSubmit();
    }
  }

  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [competitorError, setCompetitorError] = useState<string | null>(null);

  function addCompetitor() {
    const domainClean = normalizeCompetitorDomain(newDomain);
    if (!domainClean) {
      setCompetitorError("Enter a website like competitor.com.");
      return;
    }
    if (competitors.some((c) => c.domain === domainClean)) {
      setCompetitorError("That competitor is already in the list.");
      return;
    }
    if (competitors.length >= MAX_COMPETITORS) {
      setCompetitorError(`You can track up to ${MAX_COMPETITORS} competitors.`);
      return;
    }
    const name = newName.trim() || domainClean.split(".")[0].replace(/^./, (ch) => ch.toUpperCase());
    onCompetitorsChange([...competitors, { name, domain: domainClean, description: "" }]);
    setNewName("");
    setNewDomain("");
    setCompetitorError(null);
  }

  const countryOptions = COUNTRY_OPTIONS.some((c) => c.code === profile.country)
    ? COUNTRY_OPTIONS
    : [{ code: profile.country, label: profile.country }, ...COUNTRY_OPTIONS];
  const languageOptions = LANGUAGE_OPTIONS.some((l) => l.code === profile.language)
    ? LANGUAGE_OPTIONS
    : [{ code: profile.language, label: profile.language }, ...LANGUAGE_OPTIONS];
  const timezoneOptions = TIMEZONE_OPTIONS.some((t) => t.id === profile.timezone)
    ? TIMEZONE_OPTIONS
    : [{ id: profile.timezone, label: profile.timezone }, ...TIMEZONE_OPTIONS];

  // Profile strength: the four things that most improve the first report.
  const checks = [
    { label: "Name", done: profile.companyName.trim().length > 0 },
    { label: "Category", done: profile.category.trim().length > 0 },
    { label: "Description", done: profile.description.trim().length >= 40 },
    { label: "Competitor", done: competitors.length > 0 },
  ];
  const strength = checks.filter((c) => c.done).length;
  const strengthColor =
    strength === 4 ? "var(--color-chart-positive)" : strength >= 2 ? "var(--color-engine-gemini)" : "var(--color-chart-neutral)";
  const displayName = profile.companyName.trim() || domain;
  const flag = flagEmoji(profile.country);
  const countryLabel = countryOptions.find((c) => c.code === profile.country)?.label ?? profile.country;

  return (
    <div>
      <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <span className="h-1.5 w-1.5 rounded-full bg-engine-gemini" />
        Step 2 · Profile
      </span>
      <div className="mt-4">
        <StepHeader
          title="Review your brand profile"
          description="This is how we'll describe your brand when we ask AI about it. The sharper it is, the sharper your first report."
          focus
        />
      </div>

      {/* Draft status */}
      <div
        className={`mt-6 flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${
          aiGenerated ? "border-chart-positive/25 bg-chart-positive/[0.06]" : "border-amber/30 bg-amber-wash"
        }`}
      >
        <span
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${aiGenerated ? "bg-chart-positive/15 text-chart-positive" : "bg-amber/15 text-amber"}`}
        >
          {aiGenerated ? <Sparkles className="h-4 w-4" /> : <PenLine className="h-4 w-4" />}
        </span>
        <p className="text-[13.5px] leading-relaxed text-text">
          {aiGenerated ? (
            <>
              <span className="font-semibold">Drafted from {domain}.</span>{" "}
              <span className="text-text-muted">Check it over and fix anything that&apos;s off.</span>
            </>
          ) : (
            <>
              <span className="font-semibold">We couldn&apos;t draft a profile for {domain} automatically.</span>{" "}
              <span className="text-text-muted">Add a category and a one-line description and we&apos;ll take it from there.</span>
            </>
          )}
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="space-y-4">
          {/* Live brand card */}
          <div className="relative isolate overflow-hidden surface-panel p-5 shadow-[0_30px_60px_-44px_rgba(23,26,31,0.45)]">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 opacity-[0.12] blur-[50px]"
              style={{
                backgroundImage:
                  "radial-gradient(50% 80% at 0% 0%, var(--color-engine-gemini), transparent 60%), radial-gradient(40% 70% at 100% 100%, var(--color-engine-chatgpt), transparent 60%)",
              }}
            />
            <div className="flex items-center gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center surface-panel shadow-[0_8px_20px_-10px_rgba(23,26,31,0.4)]">
                <Favicon domain={domain} size={28} className="rounded-md" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[20px] font-bold tracking-[-0.02em] text-text">{displayName}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-text-muted">
                  <span>{domain}{brandPaths[0] ?? ""}</span>
                  <span className="text-text-faint">·</span>
                  {profile.category.trim() ? (
                    <span className="rounded-full bg-canvas px-2 py-0.5 font-medium text-text ring-1 ring-line ring-inset">{profile.category}</span>
                  ) : (
                    <span className="rounded-full border border-dashed border-line px-2 py-0.5 text-text-faint">No category yet</span>
                  )}
                  <span className="text-text-faint">·</span>
                  <span>
                    {flag && <span className="mr-1">{flag}</span>}
                    {countryLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[12px] font-semibold tracking-[0.1em] text-text-faint uppercase">Profile strength</p>
                <p className="text-[12px] font-semibold tabular-nums" style={{ color: strengthColor }}>
                  {strength === 4 ? "Ready" : `${strength} of 4`}
                </p>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {checks.map((c) => (
                  <span key={c.label} className="h-1.5 overflow-hidden rounded-full bg-canvas ring-1 ring-line ring-inset">
                    <span
                      className="block h-full rounded-full transition-[width] duration-500"
                      style={{ width: c.done ? "100%" : "0%", backgroundColor: strengthColor }}
                    />
                  </span>
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
                {checks.map((c) => (
                  <span key={c.label} className={`inline-flex items-center gap-1.5 text-[12.5px] ${c.done ? "text-text" : "text-text-faint"}`}>
                    {c.done ? (
                      <Check className="h-3.5 w-3.5 text-chart-positive" strokeWidth={2.5} />
                    ) : (
                      <span className="h-3.5 w-3.5 rounded-full border border-dashed border-text-faint" />
                    )}
                    {c.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <ProfileSection title="Identity" hint="What AI should know about you.">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="profile-name">Company name</FieldLabel>
                <input
                  id="profile-name"
                  type="text"
                  value={profile.companyName}
                  maxLength={80}
                  onChange={(e) => setProfile((p) => ({ ...p, companyName: e.target.value }))}
                  onKeyDown={submitOnEnter}
                  className={fieldClass}
                />
              </div>
              <div>
                <FieldLabel htmlFor="profile-category">Category</FieldLabel>
                <input
                  id="profile-category"
                  type="text"
                  value={profile.category}
                  maxLength={80}
                  onChange={(e) => setProfile((p) => ({ ...p, category: e.target.value }))}
                  onKeyDown={submitOnEnter}
                  placeholder="e.g. Project management software"
                  className={fieldClass}
                />
              </div>
            </div>
            {!profile.category.trim() && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[12.5px] text-text-faint">Quick pick:</span>
                {CATEGORY_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setProfile((p) => ({ ...p, category: s }))}
                    className="rounded-full border border-line bg-paper px-2.5 py-1 text-[12.5px] text-text-muted transition-colors hover:border-text-faint hover:text-text"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4">
              <FieldLabel htmlFor="profile-description" meta={`${profile.description.length}/500`}>
                Description
              </FieldLabel>
              <textarea
                id="profile-description"
                value={profile.description}
                onChange={(e) => setProfile((p) => ({ ...p, description: e.target.value.slice(0, 500) }))}
                rows={3}
                maxLength={500}
                placeholder={`e.g. ${displayName} helps small teams plan projects, track work and ship on time.`}
                className={`${fieldClass} h-auto resize-none py-2.5 leading-relaxed`}
              />
              <p className="mt-1.5 text-[12.5px] text-text-faint">One or two sentences: what you sell and who it&apos;s for.</p>
            </div>
          </ProfileSection>

          <ProfileSection title="Industry" hint="Where you're ranked in the Brand Index. We suggest one from your profile; change it if it's off.">
            <IndustryPicker category={profile.category} description={profile.description} market={countryLabel} onChange={onIndustryChange} />
          </ProfileSection>

          <ProfileSection title="Market" hint="Checks run as if someone were searching from here.">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="profile-country">Country</FieldLabel>
                <div className="relative">
                  {flag && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-base leading-none">{flag}</span>}
                  <select
                    id="profile-country"
                    value={profile.country}
                    onChange={(e) => {
                      const country = e.target.value;
                      setProfile((p) => ({ ...p, country, timezone: defaultTimezoneForCountry(country) }));
                    }}
                    className={`${fieldClass} ${flag ? "pl-9" : ""}`}
                  >
                    {countryOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="profile-language">Language</FieldLabel>
                <select
                  id="profile-language"
                  value={profile.language}
                  onChange={(e) => setProfile((p) => ({ ...p, language: e.target.value }))}
                  className={fieldClass}
                >
                  {languageOptions.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="profile-timezone">Timezone</FieldLabel>
                <select
                  id="profile-timezone"
                  value={profile.timezone}
                  onChange={(e) => setProfile((p) => ({ ...p, timezone: e.target.value }))}
                  className={fieldClass}
                >
                  {timezoneOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </ProfileSection>

          <ProfileSection
            title="Also known as"
            hint="Nicknames, old names or product names AI might use."
            meta={<span className="text-xs text-text-faint tabular-nums">{profile.aliases.length}/5</span>}
          >
            <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-line bg-paper px-2 py-1 transition-[border-color,box-shadow] focus-within:border-signal focus-within:shadow-[0_0_0_3px_var(--color-signal-wash)]">
              {profile.aliases.map((a) => (
                <span
                  key={a}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas py-0.5 pr-1 pl-2.5 text-[13px] text-text"
                >
                  {a}
                  <button
                    type="button"
                    aria-label={`Remove ${a}`}
                    onClick={() => setProfile((p) => ({ ...p, aliases: p.aliases.filter((x) => x !== a) }))}
                    className="grid h-5 w-5 place-items-center rounded-full text-text-faint hover:bg-line hover:text-text"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {profile.aliases.length < 5 && (
                <input
                  id="profile-alias"
                  aria-label="Also known as"
                  type="text"
                  value={aliasInput}
                  maxLength={60}
                  onChange={(e) => setAliasInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addAlias();
                    }
                  }}
                  placeholder={profile.aliases.length ? "Add another" : "Type a name, then press Enter"}
                  className="h-8 min-w-[10rem] flex-1 bg-transparent px-1.5 text-sm text-text placeholder:text-text-faint focus:outline-none"
                />
              )}
            </div>
          </ProfileSection>

          <ProfileSection
            title="Brand pages on this site"
            hint={`Only needed when your brand is one section of a larger site, like ${domain}/your-brand. Leave empty if ${domain} is all yours. Measurement counts only these pages as you.`}
            meta={<span className="text-xs text-text-faint tabular-nums">{brandPaths.length}/{MAX_BRAND_PATHS}</span>}
          >
            <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-line bg-paper px-2 py-1 transition-[border-color,box-shadow] focus-within:border-signal focus-within:shadow-[0_0_0_3px_var(--color-signal-wash)]">
              {brandPaths.map((bp) => (
                <span
                  key={bp}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas py-0.5 pr-1 pl-2.5 font-mono text-[12.5px] text-text"
                >
                  {bp}
                  <button
                    type="button"
                    aria-label={`Remove ${bp}`}
                    onClick={() => onBrandPathsChange(brandPaths.filter((x) => x !== bp))}
                    className="grid h-5 w-5 place-items-center rounded-full text-text-faint hover:bg-line hover:text-text"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {brandPaths.length < MAX_BRAND_PATHS && (
                <input
                  id="profile-brand-path"
                  aria-label="Brand page path"
                  type="text"
                  value={pathInput}
                  maxLength={120}
                  onChange={(e) => setPathInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addBrandPath();
                    }
                  }}
                  placeholder={brandPaths.length ? "Add another path" : "/your-brand, then press Enter"}
                  className="h-8 min-w-[10rem] flex-1 bg-transparent px-1.5 font-mono text-sm text-text placeholder:text-text-faint focus:outline-none"
                />
              )}
            </div>
          </ProfileSection>
        </div>

        {/* Competitors */}
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="overflow-hidden surface-panel shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="border-b border-line p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold text-text">
                  <Swords className="h-4 w-4 text-engine-claude" />
                  Competitors
                </h2>
                <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-semibold text-text-muted tabular-nums ring-1 ring-line ring-inset">
                  {competitors.length}/{MAX_COMPETITORS}
                </span>
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-text-muted">
                We&apos;ll measure your Share of Voice against these. Add 2–3 real rivals.
              </p>

              <form
                className="mt-4 space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addCompetitor();
                }}
              >
                <div className="flex h-10 items-center gap-2 rounded-lg border border-line bg-paper pr-1 pl-3 transition-[border-color,box-shadow] focus-within:border-signal focus-within:shadow-[0_0_0_3px_var(--color-signal-wash)]">
                  <Globe className="h-4 w-4 shrink-0 text-text-faint" />
                  <input
                    value={newDomain}
                    onChange={(e) => {
                      setNewDomain(e.target.value);
                      if (competitorError) setCompetitorError(null);
                    }}
                    placeholder="competitor.com"
                    aria-label="Competitor website"
                    className="min-w-0 flex-1 bg-transparent text-sm text-text placeholder:text-text-faint focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-text px-3 text-[13px] font-semibold text-paper transition-opacity hover:opacity-90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Display name (optional)"
                  aria-label="Competitor name"
                  className="h-9 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-text placeholder:text-text-faint focus:border-text-faint focus:outline-none"
                />
                {competitorError && <p className="text-xs text-red">{competitorError}</p>}
              </form>
            </div>

            {competitors.length > 0 ? (
              <ul className="max-h-[360px] divide-y divide-line overflow-y-auto">
                {competitors.map((c) => (
                  <li key={c.domain} className="group flex animate-in items-center gap-3 px-5 py-3 duration-300 fade-in slide-in-from-top-1">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-canvas">
                      <Favicon domain={c.domain} size={16} className="rounded-sm" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-text">{c.name}</span>
                      <span className="block truncate text-xs text-text-faint">{c.domain}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onCompetitorsChange(competitors.filter((x) => x.domain !== c.domain))}
                      aria-label={`Remove ${c.name}`}
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-text-faint opacity-60 transition-[opacity,color,background-color] group-hover:opacity-100 hover:bg-red-wash hover:text-red"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-6 text-center">
                <div className="mx-auto flex w-fit items-center">
                  <span className="z-10 grid h-10 w-10 place-items-center rounded-full border border-line bg-paper shadow-[0_6px_16px_-8px_rgba(23,26,31,0.4)]">
                    <Favicon domain={domain} size={18} className="rounded" />
                  </span>
                  <span className="-ml-2 h-10 w-10 rounded-full border border-dashed border-text-faint/60 bg-canvas" />
                  <span className="-ml-2 h-10 w-10 rounded-full border border-dashed border-text-faint/40 bg-canvas" />
                </div>
                <p className="mt-3 text-[13px] font-medium text-text">Who do buyers compare you with?</p>
                <p className="mt-1 text-[12.5px] text-text-muted">Optional. You can add them later from Competitors.</p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function SelectionCount({ selected, max }: { selected: number; max: number }) {
  return (
    <span className="shrink-0 pt-2 text-sm text-text-muted tabular-nums">
      <span className="font-medium text-text">{selected}</span> of {max} selected
    </span>
  );
}

function CheckboxMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-colors ${
        checked ? "border-text bg-text text-paper" : "border-line bg-paper"
      }`}
    >
      {checked && <Check className="h-3 w-3" strokeWidth={3} />}
    </span>
  );
}

function OptionMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors duration-150 ${
        checked
          ? "border-text bg-text text-paper"
          : "border-[#d2d2d7] bg-paper group-hover:border-text-faint dark:border-white/20"
      }`}
    >
      <Check
        className={`h-3 w-3 transition-transform duration-150 ${checked ? "scale-100" : "scale-0"}`}
        strokeWidth={3}
      />
    </span>
  );
}

// What each prompt topic tests, so users pick a spread instead of five
// near-duplicates. Keys match PROMPT_TEMPLATE_CATEGORIES.
const PROMPT_TOPICS: Record<string, { icon: typeof Award; accent: string; blurb: string }> = {
  "Your questions": { icon: PenLine, accent: "var(--color-text)", blurb: "Written by you" },
  Recommendation: { icon: Award, accent: "var(--color-engine-chatgpt)", blurb: "Does AI name you when asked for a pick?" },
  Comparison: { icon: Scale, accent: "var(--color-engine-gemini)", blurb: "How AI weighs you against rivals" },
  Alternatives: { icon: Shuffle, accent: "var(--color-engine-claude)", blurb: "Do you show up as the switch-to option?" },
  "Best-of lists": { icon: ListOrdered, accent: "var(--color-engine-grok)", blurb: "Top-10 style roundups" },
  "Buying guide": { icon: BookOpen, accent: "var(--color-engine-perplexity)", blurb: "Research-stage questions" },
  Pricing: { icon: Tag, accent: "var(--color-chart-neutral)", blurb: "Cost and value questions" },
  "Use case": { icon: Target, accent: "var(--color-chart-positive)", blurb: "Fit for a specific job" },
  Reputation: { icon: Star, accent: "var(--color-engine-claude)", blurb: "Trust, reviews and sentiment" },
};
const FALLBACK_TOPIC = { icon: MessageSquare, accent: "var(--color-text-muted)", blurb: "Suggested for your brand" };

function PromptsStep({
  loading,
  companyName,
  candidates,
  selected,
  onToggle,
  maxSelectable,
  customPrompt,
  setCustomPrompt,
  onAddCustom,
  onRetry,
}: {
  loading: boolean;
  companyName: string;
  candidates: Candidate[];
  selected: Set<string>;
  onToggle: (text: string) => void;
  maxSelectable: number;
  customPrompt: string;
  setCustomPrompt: (v: string) => void;
  onAddCustom: () => void;
  onRetry: () => void;
}) {
  // The user's own questions sit first so a newly added one is visible at once.
  // Suggested questions group by their topic; older template questions by category.
  const groupOf = (c: Candidate) => c.topic || c.category || "Your questions";
  const groups = new Map<string, Candidate[]>();
  const mine = candidates.filter((c) => !c.category);
  if (mine.length > 0) groups.set("Your questions", mine);
  for (const c of candidates) {
    if (!c.category) continue;
    groups.set(groupOf(c), [...(groups.get(groupOf(c)) ?? []), c]);
  }
  const atMax = selected.size >= maxSelectable;
  // Selection order doubles as slot order in the tray.
  const picked = Array.from(selected);
  const categoryOf = new Map(candidates.map((c) => [c.text, groupOf(c)]));
  const topicsCovered = new Set(picked.map((t) => categoryOf.get(t) ?? "Your questions")).size;
  const showSlots = maxSelectable <= 12;
  const brand = companyName || "your brand";
  const draft = customPrompt.trim();
  const canAdd = draft.length > 0 && !atMax;
  const [addError, setAddError] = useState<string | null>(null);
  const customRef = useRef<HTMLInputElement>(null);
  const wasFull = useRef(atMax);

  // When a full set frees a slot, hand focus straight to the custom box.
  useEffect(() => {
    if (wasFull.current && !atMax) customRef.current?.focus();
    wasFull.current = atMax;
  }, [atMax]);

  function submitCustom() {
    if (!canAdd) return;
    if (draft.length < 8) {
      setAddError("Make it a full question, at least 8 characters.");
      return;
    }
    if (candidates.some((c) => c.text.toLowerCase() === draft.toLowerCase())) {
      setAddError("That question is already in the list.");
      return;
    }
    setAddError(null);
    onAddCustom();
  }

  return (
    <div>
      <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-text-muted uppercase shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <span className="h-1.5 w-1.5 rounded-full bg-engine-perplexity" />
        Step 3 · Prompts
      </span>
      <div className="mt-4">
        <StepHeader
          title="Choose the questions to ask"
          description={
            loading ? (
              `Drafting questions buyers might ask AI about ${brand}…`
            ) : (
              <>
                These are the exact questions we&apos;ll put to the AI assistants you choose, then check whether{" "}
                <span className="font-medium text-text">{brand}</span> shows up in the answer. Pick up to {maxSelectable}. A mix of topics gives the truest picture.
              </>
            )
          }
          focus
        />
      </div>

      {loading ? (
        <div className="mt-8 overflow-hidden surface-panel p-5">
          <div className="flex items-center gap-3">
            <span className="flex items-center -space-x-1.5">
              {MARKETED_ENGINES.map((id, i) => (
                <span
                  key={id}
                  className="grid h-7 w-7 animate-pulse place-items-center rounded-full border border-line bg-paper"
                  style={{ animationDelay: `${i * 150}ms` }}
                >
                  <EngineLogo id={id} variant="brand" className="h-3.5 w-3.5 text-text" />
                </span>
              ))}
            </span>
            <span className="inline-flex items-center gap-2 text-sm text-text-muted">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Writing questions in your buyers&apos; words…
            </span>
          </div>
          <ul className="mt-5 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3.5 rounded-xl border border-line px-4 py-4">
                <span className="h-5 w-5 shrink-0 rounded-full bg-line" />
                <span className="h-3 animate-pulse rounded bg-line" style={{ width: `${55 + ((i * 17) % 35)}%`, animationDelay: `${i * 120}ms` }} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          {/* Library */}
          <div className="min-w-0">
            {candidates.length === 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3">
                <p className="text-[13.5px] text-text-muted">We couldn&apos;t draft suggestions. Try again, or write your own question below.</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas"
                >
                  Try again
                </button>
              </div>
            )}
            {/* Add your own */}
            <div className={`rounded-2xl border bg-paper p-2 shadow-[0_10px_30px_-20px_rgba(23,26,31,0.35)] transition-[border-color,box-shadow,opacity] ${atMax ? "border-line opacity-60" : addError ? "border-red/50" : "border-line"} focus-within:border-text-faint focus-within:shadow-[0_0_0_4px_var(--color-signal-wash),0_10px_30px_-20px_rgba(23,26,31,0.35)]`}>
              <div className="flex items-center gap-2 pl-2.5">
                <PenLine className="h-4 w-4 shrink-0 text-text-faint" />
                <input
                  ref={customRef}
                  id="custom-prompt"
                  type="text"
                  aria-label="Add your own question"
                  value={customPrompt}
                  onChange={(e) => {
                    setCustomPrompt(e.target.value);
                    if (addError) setAddError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      submitCustom();
                    }
                  }}
                  placeholder={`Ask your own, e.g. What's the best alternative to ${companyName || "Acme"}?`}
                  maxLength={300}
                  disabled={atMax}
                  className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-text placeholder:text-text-faint focus:outline-none disabled:cursor-not-allowed"
                />
                {customPrompt && <span className="hidden text-xs text-text-faint tabular-nums sm:inline">{customPrompt.length}/300</span>}
                <button
                  type="button"
                  onClick={submitCustom}
                  disabled={!canAdd}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-text px-4 text-sm font-semibold text-paper transition-opacity disabled:cursor-not-allowed disabled:opacity-25"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
            </div>
            <p className={`mt-2 px-1 text-[12.5px] ${addError ? "text-red" : "text-text-faint"}`}>
              {addError
                ? addError
                : atMax
                ? "Your set is full. Remove one on the right to add your own."
                : "Your own questions are selected automatically and count toward the limit."}
            </p>

            <div className="mt-7 space-y-7">
              {Array.from(groups.entries()).map(([group, items]) => {
                const topic = PROMPT_TOPICS[group] ?? FALLBACK_TOPIC;
                const blurb = PROMPT_TOPICS[group] ? topic.blurb : items[0]?.topic ? "Suggested for this topic" : topic.blurb;
                const Icon = topic.icon;
                const pickedInGroup = items.filter((c) => selected.has(c.text)).length;
                return (
                  <section key={group}>
                    <div className="mb-3 flex items-center gap-3">
                      <span
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
                        style={{ color: topic.accent, backgroundColor: `color-mix(in srgb, ${topic.accent} 13%, transparent)` }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14px] font-semibold text-text">{group}</h3>
                        <p className="text-[12.5px] text-text-faint">{blurb}</p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${pickedInGroup ? "bg-text text-paper" : "bg-canvas text-text-faint ring-1 ring-line ring-inset"}`}
                      >
                        {pickedInGroup}/{items.length}
                      </span>
                    </div>
                    <ul className="space-y-2">
                      {items.map((c) => {
                        const isSelected = selected.has(c.text);
                        const disabled = !isSelected && atMax;
                        const slot = picked.indexOf(c.text) + 1;
                        return (
                          <li key={c.text}>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isSelected}
                              disabled={disabled}
                              title={disabled ? "Your set is full. Remove one to swap this in." : undefined}
                              onClick={() => onToggle(c.text)}
                              className={`group relative flex w-full items-center gap-3.5 overflow-hidden rounded-xl border bg-paper px-4 py-3.5 text-left transition-[border-color,background-color,box-shadow,opacity,transform] duration-200 ${
                                isSelected
                                  ? "border-transparent"
                                  : disabled
                                    ? "cursor-not-allowed border-line opacity-60"
                                    : "border-line hover:-translate-y-px hover:border-text-faint/60 hover:shadow-[0_10px_24px_-18px_rgba(23,26,31,0.5)]"
                              }`}
                              style={isSelected ? { boxShadow: `0 0 0 1.5px ${topic.accent}, 0 12px 28px -20px ${topic.accent}` } : undefined}
                            >
                              {isSelected && <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: topic.accent }} />}
                              <OptionMark checked={isSelected} />
                              <span className="min-w-0 flex-1">
                                <span className={`block text-[15px] leading-snug ${isSelected ? "font-medium text-text" : "text-text"}`}>{c.text}</span>
                                {(c.persona || c.intent) && (
                                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                                    {c.persona && (
                                      <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-text-muted ring-1 ring-line ring-inset">{c.persona}</span>
                                    )}
                                    {c.intent && (
                                      <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-text-muted ring-1 ring-line ring-inset">{INTENT_LABELS[c.intent]}</span>
                                    )}
                                  </span>
                                )}
                              </span>
                              {isSelected && (
                                <span
                                  className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums"
                                  style={{ color: topic.accent, backgroundColor: `color-mix(in srgb, ${topic.accent} 13%, transparent)` }}
                                >
                                  #{slot}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>

          {/* Question set tray */}
          <aside className="lg:sticky lg:top-8 lg:self-start">
            <div className="overflow-hidden surface-panel shadow-[0_24px_50px_-36px_rgba(23,26,31,0.5)]">
              <div className="border-b border-line p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[15px] font-semibold text-text">Your question set</h2>
                  {selected.size > 0 && (
                    <button
                      type="button"
                      onClick={() => picked.forEach((text) => onToggle(text))}
                      className="text-[12.5px] font-medium text-text-faint transition-colors hover:text-text"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <p className="font-display mt-2 text-[28px] leading-none font-bold tracking-tight text-text tabular-nums">
                  {selected.size}
                  <span className="text-[15px] font-medium text-text-faint"> / {maxSelectable}</span>
                </p>
                {showSlots && (
                  <div aria-hidden className="mt-3 flex gap-1">
                    {Array.from({ length: maxSelectable }).map((_, i) => {
                      const text = picked[i];
                      const accent = text ? (PROMPT_TOPICS[categoryOf.get(text) ?? ""] ?? FALLBACK_TOPIC).accent : undefined;
                      return (
                        <span
                          key={i}
                          className="h-1.5 flex-1 rounded-full bg-line transition-colors duration-300"
                          style={accent ? { backgroundColor: accent } : undefined}
                        />
                      );
                    })}
                  </div>
                )}
                <p className="mt-2.5 text-[12.5px] text-text-muted">
                  {selected.size === 0
                    ? "Pick at least one to continue."
                    : `${topicsCovered} topic${topicsCovered === 1 ? "" : "s"} covered${topicsCovered < Math.min(3, selected.size) ? ". Try mixing topics." : "."}`}
                </p>
              </div>

              {picked.length > 0 ? (
                <ol className="max-h-[340px] divide-y divide-line overflow-y-auto">
                  {picked.map((text, i) => {
                    const topic = PROMPT_TOPICS[categoryOf.get(text) ?? ""] ?? FALLBACK_TOPIC;
                    return (
                      <li key={text} className="group flex animate-in items-start gap-3 px-5 py-3 duration-300 fade-in slide-in-from-right-1">
                        <span
                          className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-text"
                          style={{ backgroundColor: `color-mix(in srgb, ${topic.accent} 18%, transparent)` }}
                        >
                          {i + 1}
                        </span>
                        <span className="line-clamp-2 flex-1 text-[13px] leading-snug text-text">{text}</span>
                        <button
                          type="button"
                          onClick={() => onToggle(text)}
                          aria-label={`Remove "${text}"`}
                          className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-text-faint opacity-60 transition-[opacity,color,background-color] group-hover:opacity-100 hover:bg-red-wash hover:text-red"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="px-5 py-6 text-center text-[13px] text-text-faint">Questions you pick land here.</div>
              )}

              <div className="border-t border-line bg-canvas/60 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex items-center -space-x-1.5">
                    {MARKETED_ENGINES.map((id) => (
                      <span key={id} className="grid h-6 w-6 place-items-center rounded-full border border-line bg-paper">
                        <EngineLogo id={id} variant="brand" className="h-3 w-3 text-text" />
                      </span>
                    ))}
                  </span>
                  <p className="text-[12.5px] leading-snug text-text-muted">
                    <span className="font-semibold text-text tabular-nums">{selected.size}</span> question{selected.size === 1 ? "" : "s"} ready to run
                  </p>
                </div>
                <p className="mt-2 text-[12px] text-text-faint">You choose the assistants on the next step.</p>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function EnginesStep({
  loading,
  plan,
  engines,
  selected,
  maxEngines,
  onToggle,
  onRetry,
}: {
  loading: boolean;
  plan: string;
  engines: EngineOption[];
  selected: Set<string>;
  maxEngines: number;
  onToggle: (id: string, locked: boolean) => void;
  onRetry: () => void;
}) {
  const atMax = selected.size >= maxEngines;

  return (
    <div>
      <StepHeader
        title="Pick the AI engines to track"
        description={
          <>
            Your <span className="capitalize">{plan}</span> plan tracks up to {maxEngines} engine
            {maxEngines === 1 ? "" : "s"}. Nothing runs until you start a check from your dashboard. You can change this later in Settings.
          </>
        }
        aside={!loading && <SelectionCount selected={selected.size} max={maxEngines} />}
        focus
      />

      {!loading && engines.length === 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas/60 px-4 py-3">
          <p className="text-[13.5px] text-text-muted">We couldn&apos;t load the engines.</p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-9 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium text-text transition-colors hover:bg-canvas"
          >
            Try again
          </button>
        </div>
      )}

      <ul className="mt-8 divide-y divide-line overflow-hidden rounded-lg border border-line bg-paper">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3.5 px-4 py-3.5">
                <span className="h-9 w-9 rounded-lg bg-line" />
                <span className="h-3 w-32 animate-pulse rounded bg-line" />
              </li>
            ))
          : engines.map((e) => {
              const isSelected = selected.has(e.id);
              const disabled = e.locked || (!isSelected && atMax);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    disabled={disabled}
                    onClick={() => onToggle(e.id, e.locked)}
                    className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-canvas/60 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                  >
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-paper ${e.locked ? "opacity-50" : ""}`}>
                      <EngineMark id={e.id} className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-medium ${e.locked ? "text-text-faint" : "text-text"}`}>{e.label}</span>
                      <span className="block truncate font-mono text-xs text-text-faint">
                        {(PROVIDER_SOURCED_ENGINES as readonly string[]).includes(e.id) ? "via a licensed search-data provider" : e.model}
                      </span>
                    </span>
                    {e.locked ? (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-text-faint">
                        <Lock className="h-3.5 w-3.5" />
                        Not on your plan
                      </span>
                    ) : (
                      <CheckboxMark checked={isSelected} />
                    )}
                  </button>
                </li>
              );
            })}
      </ul>
    </div>
  );
}
