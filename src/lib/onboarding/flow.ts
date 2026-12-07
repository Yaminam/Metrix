import { parseBrandUrl } from "@/lib/brand-url";
// The onboarding wizard's decisions, kept free of React and server imports so they are unit-tested:
// which step comes next, when Continue is allowed, how selections are capped, and when a step's
// data has to be drafted again. The component only holds state and renders.

export type WizardStep = "domain" | "profile" | "prompts" | "engines";

export const STEP_ORDER: readonly WizardStep[] = ["domain", "profile", "prompts", "engines"];

/** 1-based step number, as the stepper shows it. */
export function stepNumber(step: WizardStep): number {
  return STEP_ORDER.indexOf(step) + 1;
}

export function previousStep(step: WizardStep): WizardStep | null {
  const i = STEP_ORDER.indexOf(step);
  return i > 0 ? STEP_ORDER[i - 1] : null;
}

export function nextStep(step: WizardStep): WizardStep | null {
  const i = STEP_ORDER.indexOf(step);
  return i >= 0 && i < STEP_ORDER.length - 1 ? STEP_ORDER[i + 1] : null;
}

/** Where a fresh or resumed setup opens. */
export function initialStep(resumeStep?: "prompts" | "engines" | null): WizardStep {
  return resumeStep === "prompts" || resumeStep === "engines" ? resumeStep : "domain";
}

/**
 * The label on the last step's button. Finishing tries to start the first run (startFirstRun), but
 * that can still be refused (credits, spend pause), so the label does not promise one.
 */
export const FINISH_LABEL = "Finish setup";

// ── Domain ────────────────────────────────────────────────────────────────

/** What the user typed, reduced to a bare lowercase host ("https://www.Acme.com/x" -> "acme.com"). */
export function normalizeDomainInput(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/[/?#].*$/, "")
    .toLowerCase();
}

/** Host plus brand path ("https://www.VIPBags.com/Caprese/" -> "vipbags.com/caprese"): what the profile was drafted from. */
export function brandInputKey(value: string): string {
  const parsed = parseBrandUrl(value);
  return parsed ? `${parsed.host}${parsed.path}` : normalizeDomainInput(value);
}

export function looksLikeDomain(host: string): boolean {
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host);
}

/**
 * Continuing from the domain step reads the homepage again (an AI call, and it overwrites
 * whatever the user edited on the profile). Skip that when they only went Back and the
 * domain is the same one the profile was drafted from.
 */
export function needsReanalysis(domainInput: string, analysedDomain: string, hasProfile: boolean): boolean {
  if (!hasProfile || !analysedDomain) return true;
  return brandInputKey(domainInput) !== analysedDomain.toLowerCase();
}

// ── Profile ───────────────────────────────────────────────────────────────

export const PROFILE_LIMITS = { name: 80, category: 80, description: 500, alias: 60, aliases: 5 } as const;

export type ProfileLike = {
  companyName: string;
  category: string;
  description: string;
  country: string;
  language: string;
  timezone: string;
  aliases: string[];
};

function squash(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Trims, caps and dedupes what the profile form sent. Used by the server before saving. */
export function cleanProfile<T extends ProfileLike>(profile: T): T {
  const seen = new Set<string>();
  const aliases: string[] = [];
  for (const raw of Array.isArray(profile.aliases) ? profile.aliases : []) {
    const alias = squash(raw, PROFILE_LIMITS.alias);
    const key = alias.toLowerCase();
    if (!alias || seen.has(key)) continue;
    seen.add(key);
    aliases.push(alias);
    if (aliases.length >= PROFILE_LIMITS.aliases) break;
  }
  return {
    ...profile,
    companyName: squash(profile.companyName, PROFILE_LIMITS.name),
    category: squash(profile.category, PROFILE_LIMITS.category),
    description: squash(profile.description, PROFILE_LIMITS.description),
    country: squash(profile.country, 8),
    language: squash(profile.language, 8),
    timezone: squash(profile.timezone, 64),
    aliases,
  };
}

/** Adds an alias unless it is empty, a duplicate (any casing) or the list is full. */
export function addAlias(aliases: string[], raw: string): string[] {
  const alias = squash(raw, PROFILE_LIMITS.alias);
  if (!alias || aliases.length >= PROFILE_LIMITS.aliases) return aliases;
  if (aliases.some((a) => a.toLowerCase() === alias.toLowerCase())) return aliases;
  return [...aliases, alias];
}

/** A stable string for "did the saved profile change since suggestions were drafted". */
export function profileSnapshot(profile: ProfileLike): string {
  return JSON.stringify(profile);
}

/** Prompt suggestions are drafted from the saved profile, so a changed profile makes them stale. */
export function suggestionsAreStale(savedSnapshot: string | null, profile: ProfileLike): boolean {
  return savedSnapshot !== null && savedSnapshot !== profileSnapshot(profile);
}

// ── Prompts ───────────────────────────────────────────────────────────────

export type PromptCandidate = { text: string; category: string };

export function normalizePromptText(raw: string): string {
  return raw.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

export const MIN_PROMPT_LENGTH = 8;
export const MAX_PROMPT_LENGTH = 300;

/** The set that starts ticked: the first `max` suggestions, in the order they were drafted. */
export function preselect(candidates: readonly { text: string }[], max: number): Set<string> {
  return new Set(candidates.slice(0, Math.max(0, max)).map((c) => c.text));
}

/** Ticks or unticks `key`. Ticking is ignored once `max` are selected; unticking always works. */
export function toggleSelection(selected: ReadonlySet<string>, key: string, max: number): Set<string> {
  const next = new Set(selected);
  if (next.has(key)) next.delete(key);
  else if (next.size < max) next.add(key);
  return next;
}

export type AddCustomResult<C extends PromptCandidate> =
  | { ok: true; candidates: C[]; selected: Set<string>; text: string }
  | { ok: false; reason: "short" | "duplicate" | "full" };

/** The user's own question: needs a real sentence, must not repeat one already listed, and counts toward the cap. */
export function addCustomPrompt<C extends PromptCandidate>(
  candidates: readonly C[],
  selected: ReadonlySet<string>,
  raw: string,
  max: number,
  make: (text: string) => C,
): AddCustomResult<C> {
  const text = normalizePromptText(raw).slice(0, MAX_PROMPT_LENGTH);
  if (text.length < MIN_PROMPT_LENGTH) return { ok: false, reason: "short" };
  if (candidates.some((c) => normalizePromptText(c.text).toLowerCase() === text.toLowerCase())) return { ok: false, reason: "duplicate" };
  if (selected.size >= max) return { ok: false, reason: "full" };
  return { ok: true, candidates: [...candidates, make(text)], selected: new Set(selected).add(text), text };
}

/** The candidates to save, in display order, deduped by their normalised text. */
export function chosenCandidates<C extends { text: string }>(candidates: readonly C[], selected: ReadonlySet<string>): C[] {
  const seen = new Set<string>();
  const out: C[] = [];
  for (const c of candidates) {
    if (!selected.has(c.text)) continue;
    const key = normalizePromptText(c.text).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

// ── Engines ───────────────────────────────────────────────────────────────

export type EngineChoice = { id: string; locked: boolean };

/** Starts with the first unlocked engines up to the plan's limit (the trial only unlocks ChatGPT). */
export function defaultEngines(options: readonly EngineChoice[], max: number): Set<string> {
  return new Set(
    options
      .filter((e) => !e.locked)
      .map((e) => e.id)
      .slice(0, Math.max(0, max)),
  );
}

/** Locked engines can never be ticked. Otherwise the same rules as prompts. */
export function toggleEngine(selected: ReadonlySet<string>, id: string, locked: boolean, max: number): Set<string> {
  if (locked) return new Set(selected);
  return toggleSelection(selected, id, max);
}

// ── Continue button ───────────────────────────────────────────────────────

export type FlowState = {
  step: WizardStep;
  domainInput: string;
  companyName: string;
  promptsLoading: boolean;
  selectedPrompts: number;
  enginesLoading: boolean;
  selectedEngines: number;
};

/** Whether Continue is enabled on the current step. Busy is handled by the shell. */
export function canAdvance(s: FlowState): boolean {
  switch (s.step) {
    case "domain":
      return s.domainInput.trim().length > 0;
    case "profile":
      return s.companyName.trim().length > 0;
    case "prompts":
      return !s.promptsLoading && s.selectedPrompts > 0;
    case "engines":
      return !s.enginesLoading && s.selectedEngines > 0;
  }
}

// ── Latest-request guard ──────────────────────────────────────────────────

/**
 * Only the newest request may write its result. Going Back while suggestions are loading,
 * changing the profile and continuing starts a second request; the first must not land on
 * top of it when it finishes later.
 */
export function createRequestGate() {
  let latest = 0;
  return {
    next(): number {
      latest += 1;
      return latest;
    },
    isLatest(id: number): boolean {
      return id === latest;
    },
    /** Drops every request still in flight (e.g. the step was left or the data went stale). */
    invalidate(): void {
      latest += 1;
    },
  };
}
