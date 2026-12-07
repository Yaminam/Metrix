import { describe, expect, it } from "vitest";
import {
  FINISH_LABEL,
  MAX_PROMPT_LENGTH,
  PROFILE_LIMITS,
  STEP_ORDER,
  addAlias,
  addCustomPrompt,
  canAdvance,
  chosenCandidates,
  cleanProfile,
  createRequestGate,
  defaultEngines,
  initialStep,
  looksLikeDomain,
  needsReanalysis,
  nextStep,
  normalizeDomainInput,
  preselect,
  previousStep,
  profileSnapshot,
  stepNumber,
  suggestionsAreStale,
  toggleEngine,
  toggleSelection,
  type FlowState,
  type ProfileLike,
} from "@/lib/onboarding/flow";

const profile = (over: Partial<ProfileLike> = {}): ProfileLike => ({
  companyName: "Acme",
  category: "Project management software",
  description: "Plans work for small teams.",
  country: "IN",
  language: "en",
  timezone: "Asia/Kolkata",
  aliases: [],
  ...over,
});

const state = (over: Partial<FlowState> = {}): FlowState => ({
  step: "domain",
  domainInput: "",
  companyName: "",
  promptsLoading: false,
  selectedPrompts: 0,
  enginesLoading: false,
  selectedEngines: 0,
  ...over,
});

describe("step order", () => {
  it("has four steps in order and numbers them from 1", () => {
    expect(STEP_ORDER).toEqual(["domain", "profile", "prompts", "engines"]);
    expect(STEP_ORDER.map(stepNumber)).toEqual([1, 2, 3, 4]);
  });

  it("walks forward and back through every step", () => {
    expect(nextStep("domain")).toBe("profile");
    expect(nextStep("profile")).toBe("prompts");
    expect(nextStep("prompts")).toBe("engines");
    expect(nextStep("engines")).toBeNull();
    expect(previousStep("engines")).toBe("prompts");
    expect(previousStep("prompts")).toBe("profile");
    expect(previousStep("profile")).toBe("domain");
    expect(previousStep("domain")).toBeNull();
  });

  it("forward then back returns to the same step", () => {
    for (const step of STEP_ORDER.slice(0, -1)) {
      const forward = nextStep(step);
      expect(forward).not.toBeNull();
      expect(previousStep(forward!)).toBe(step);
    }
  });

  it("opens a fresh setup on the domain and a resumed one on its step", () => {
    expect(initialStep()).toBe("domain");
    expect(initialStep(null)).toBe("domain");
    expect(initialStep("prompts")).toBe("prompts");
    expect(initialStep("engines")).toBe("engines");
  });

  it("finishes with a label that does not promise a run", () => {
    expect(FINISH_LABEL).toBe("Finish setup");
    expect(FINISH_LABEL.toLowerCase()).not.toContain("run");
  });
});

describe("domain input", () => {
  it("reduces what was typed to a bare lowercase host", () => {
    expect(normalizeDomainInput("  https://www.Acme.com/pricing?x=1#top ")).toBe("acme.com");
    expect(normalizeDomainInput("HTTP://Sub.Example.CO.IN")).toBe("sub.example.co.in");
    expect(normalizeDomainInput("acme.com?ref=x")).toBe("acme.com");
    expect(normalizeDomainInput("")).toBe("");
  });

  it("recognises something that looks like a domain", () => {
    expect(looksLikeDomain("acme.com")).toBe(true);
    expect(looksLikeDomain("my-brand.co.in")).toBe(true);
    expect(looksLikeDomain("acme")).toBe(false);
    expect(looksLikeDomain("acme .com")).toBe(false);
    expect(looksLikeDomain("")).toBe(false);
  });

  it("reads the homepage again only when needed", () => {
    // Nothing analysed yet, or no profile: always analyse.
    expect(needsReanalysis("acme.com", "", false)).toBe(true);
    expect(needsReanalysis("acme.com", "acme.com", false)).toBe(true);
    expect(needsReanalysis("acme.com", "", true)).toBe(true);
    // Back to the step with the same domain: keep the edited profile.
    expect(needsReanalysis("acme.com", "acme.com", true)).toBe(false);
    expect(needsReanalysis("https://www.Acme.com/", "acme.com", true)).toBe(false);
    // A different domain: analyse again.
    expect(needsReanalysis("other.com", "acme.com", true)).toBe(true);
  });
});

describe("Continue button", () => {
  it("needs a domain on step 1", () => {
    expect(canAdvance(state({ step: "domain", domainInput: "" }))).toBe(false);
    expect(canAdvance(state({ step: "domain", domainInput: "   " }))).toBe(false);
    expect(canAdvance(state({ step: "domain", domainInput: "acme.com" }))).toBe(true);
  });

  it("needs a company name on step 2", () => {
    expect(canAdvance(state({ step: "profile", companyName: "  " }))).toBe(false);
    expect(canAdvance(state({ step: "profile", companyName: "Acme" }))).toBe(true);
  });

  it("needs at least one prompt, and no load in progress, on step 3", () => {
    expect(canAdvance(state({ step: "prompts", selectedPrompts: 0 }))).toBe(false);
    expect(canAdvance(state({ step: "prompts", selectedPrompts: 3, promptsLoading: true }))).toBe(false);
    expect(canAdvance(state({ step: "prompts", selectedPrompts: 3 }))).toBe(true);
  });

  it("needs at least one engine, and no load in progress, on step 4", () => {
    expect(canAdvance(state({ step: "engines", selectedEngines: 0 }))).toBe(false);
    expect(canAdvance(state({ step: "engines", selectedEngines: 1, enginesLoading: true }))).toBe(false);
    expect(canAdvance(state({ step: "engines", selectedEngines: 1 }))).toBe(true);
  });
});

describe("profile cleaning", () => {
  it("trims, squashes whitespace and caps lengths", () => {
    const cleaned = cleanProfile(
      profile({
        companyName: `  ${"A".repeat(200)}  `,
        category: "  Project\n\tmanagement   software ",
        description: "x".repeat(900),
      }),
    );
    expect(cleaned.companyName).toHaveLength(PROFILE_LIMITS.name);
    expect(cleaned.category).toBe("Project management software");
    expect(cleaned.description).toHaveLength(PROFILE_LIMITS.description);
  });

  it("strips control characters", () => {
    expect(cleanProfile(profile({ companyName: "Ac\u0000me\u0007 Inc" })).companyName).toBe("Ac me Inc");
  });

  it("dedupes aliases in any casing, drops blanks and keeps at most five", () => {
    const cleaned = cleanProfile(profile({ aliases: ["Acme", "ACME", " ", "", "Acme HQ", "a", "b", "c", "d", "e"] }));
    expect(cleaned.aliases).toEqual(["Acme", "Acme HQ", "a", "b", "c"]);
  });

  it("caps each alias length", () => {
    expect(cleanProfile(profile({ aliases: ["z".repeat(200)] })).aliases[0]).toHaveLength(PROFILE_LIMITS.alias);
  });

  it("survives a non-array alias list", () => {
    expect(cleanProfile(profile({ aliases: undefined as unknown as string[] })).aliases).toEqual([]);
  });

  it("keeps extra fields on the object it was given", () => {
    const cleaned = cleanProfile({ ...profile(), extra: 1 });
    expect(cleaned.extra).toBe(1);
  });

  it("is idempotent", () => {
    const once = cleanProfile(profile({ companyName: "  Acme  ", aliases: ["A", "a", "B"] }));
    expect(cleanProfile(once)).toEqual(once);
  });
});

describe("aliases", () => {
  it("adds a trimmed alias", () => {
    expect(addAlias([], "  Acme HQ ")).toEqual(["Acme HQ"]);
  });

  it("returns the same list when nothing changes", () => {
    const list = ["Acme"];
    expect(addAlias(list, "")).toBe(list);
    expect(addAlias(list, "   ")).toBe(list);
    expect(addAlias(list, "acme")).toBe(list);
  });

  it("stops at five", () => {
    const five = ["a", "b", "c", "d", "e"];
    expect(addAlias(five, "f")).toBe(five);
  });
});

describe("suggestion staleness", () => {
  it("is never stale before anything was saved", () => {
    expect(suggestionsAreStale(null, profile())).toBe(false);
  });

  it("is fresh when the profile is unchanged and stale when it changed", () => {
    const saved = profileSnapshot(profile());
    expect(suggestionsAreStale(saved, profile())).toBe(false);
    expect(suggestionsAreStale(saved, profile({ category: "CRM" }))).toBe(true);
    expect(suggestionsAreStale(saved, profile({ aliases: ["x"] }))).toBe(true);
  });
});

describe("prompt selection", () => {
  const candidates = ["q1 long enough", "q2 long enough", "q3 long enough", "q4 long enough", "q5 long enough", "q6 long enough", "q7 long enough"].map(
    (text) => ({ text, category: "Recommendation" }),
  );

  it("preselects the first `max` in order", () => {
    expect([...preselect(candidates, 5)]).toEqual(candidates.slice(0, 5).map((c) => c.text));
    expect(preselect(candidates, 0).size).toBe(0);
    expect(preselect(candidates, -3).size).toBe(0);
    expect(preselect(candidates.slice(0, 2), 5).size).toBe(2);
  });

  it("ticks up to the cap and ignores more", () => {
    let sel = new Set<string>();
    for (const c of candidates) sel = toggleSelection(sel, c.text, 5);
    expect(sel.size).toBe(5);
    expect(sel.has("q6 long enough")).toBe(false);
  });

  it("unticks even at the cap, freeing a slot", () => {
    let sel = preselect(candidates, 5);
    sel = toggleSelection(sel, "q1 long enough", 5);
    expect(sel.size).toBe(4);
    sel = toggleSelection(sel, "q6 long enough", 5);
    expect(sel.has("q6 long enough")).toBe(true);
  });

  it("does not mutate the set it was given", () => {
    const before = new Set(["q1 long enough"]);
    const after = toggleSelection(before, "q2 long enough", 5);
    expect(before.size).toBe(1);
    expect(after.size).toBe(2);
  });

  it("adds the user's own question, selected and counted", () => {
    const sel = preselect(candidates, 3);
    const res = addCustomPrompt(candidates, sel, "  What is the best alternative to Acme?  ", 5, (text) => ({ text, category: "" }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.candidates).toHaveLength(candidates.length + 1);
    expect(res.selected.has("What is the best alternative to Acme?")).toBe(true);
    expect(res.selected.size).toBe(4);
    expect(res.candidates.at(-1)).toEqual({ text: "What is the best alternative to Acme?", category: "" });
  });

  it("rejects a too-short question", () => {
    expect(addCustomPrompt(candidates, new Set(), "too few", 5, (text) => ({ text, category: "" }))).toEqual({ ok: false, reason: "short" });
    expect(addCustomPrompt(candidates, new Set(), "        ", 5, (text) => ({ text, category: "" }))).toEqual({ ok: false, reason: "short" });
  });

  it("rejects a duplicate in any casing or spacing", () => {
    const res = addCustomPrompt(candidates, new Set(), "Q1   LONG enough", 5, (text) => ({ text, category: "" }));
    expect(res).toEqual({ ok: false, reason: "duplicate" });
  });

  it("rejects a question when the set is full", () => {
    const res = addCustomPrompt(candidates, preselect(candidates, 5), "A brand new full question here", 5, (text) => ({ text, category: "" }));
    expect(res).toEqual({ ok: false, reason: "full" });
  });

  it("caps the length of the question it adds", () => {
    const res = addCustomPrompt([], new Set(), "w".repeat(MAX_PROMPT_LENGTH + 100), 5, (text) => ({ text, category: "" }));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.text).toHaveLength(MAX_PROMPT_LENGTH);
  });

  it("saves the chosen candidates in display order, once each", () => {
    const list = [
      { text: "First question here", category: "A" },
      { text: "Second question here", category: "B" },
      { text: "second  QUESTION here", category: "C" },
      { text: "Third question here", category: "A" },
    ];
    const chosen = chosenCandidates(list, new Set(["Third question here", "Second question here", "second  QUESTION here"]));
    expect(chosen.map((c) => c.text)).toEqual(["Second question here", "Third question here"]);
  });

  it("saves nothing when nothing is selected", () => {
    expect(chosenCandidates(candidates, new Set())).toEqual([]);
  });
});

describe("engine selection", () => {
  const options = [
    { id: "chatgpt", locked: false },
    { id: "gemini", locked: true },
    { id: "claude", locked: true },
    { id: "perplexity", locked: true },
    { id: "grok", locked: true },
  ];
  const paid = options.map((o) => ({ ...o, locked: false }));

  it("on the trial only ChatGPT is ever selected, even with room for more", () => {
    expect([...defaultEngines(options, 1)]).toEqual(["chatgpt"]);
    expect([...defaultEngines(options, 5)]).toEqual(["chatgpt"]);
  });

  it("on a paid plan starts with the first engines up to the limit", () => {
    expect([...defaultEngines(paid, 3)]).toEqual(["chatgpt", "gemini", "claude"]);
    expect(defaultEngines(paid, 5).size).toBe(5);
    expect(defaultEngines(paid, 0).size).toBe(0);
  });

  it("never ticks a locked engine", () => {
    const sel = toggleEngine(new Set(["chatgpt"]), "gemini", true, 5);
    expect([...sel]).toEqual(["chatgpt"]);
  });

  it("respects the plan limit and lets the user swap", () => {
    let sel = defaultEngines(paid, 2);
    sel = toggleEngine(sel, "claude", false, 2);
    expect(sel.has("claude")).toBe(false);
    // Unticking gemini frees a slot, so claude can take it.
    sel = toggleEngine(sel, "gemini", false, 2);
    expect(sel.has("gemini")).toBe(false);
    sel = toggleEngine(sel, "claude", false, 2);
    expect([...sel].sort()).toEqual(["chatgpt", "claude"]);
  });
});

describe("request gate", () => {
  it("lets only the newest request write", () => {
    const gate = createRequestGate();
    const first = gate.next();
    expect(gate.isLatest(first)).toBe(true);
    const second = gate.next();
    expect(gate.isLatest(first)).toBe(false);
    expect(gate.isLatest(second)).toBe(true);
  });

  it("invalidate drops every request in flight", () => {
    const gate = createRequestGate();
    const id = gate.next();
    gate.invalidate();
    expect(gate.isLatest(id)).toBe(false);
    // A request started afterwards is valid again.
    expect(gate.isLatest(gate.next())).toBe(true);
  });

  it("keeps a slow first request from overwriting a fast second one", async () => {
    const gate = createRequestGate();
    let result = "";
    const run = async (label: string, ms: number) => {
      const id = gate.next();
      await new Promise((r) => setTimeout(r, ms));
      if (gate.isLatest(id)) result = label;
    };
    await Promise.all([run("old profile", 20), run("new profile", 1)]);
    expect(result).toBe("new profile");
  });
});

describe("back and forward keep state", () => {
  it("keeps the prompt selection when the profile is unchanged", () => {
    const saved = profileSnapshot(profile());
    const sel = preselect([{ text: "a question here" }], 5);
    // Back to profile, Continue with no edits: suggestions stay.
    expect(suggestionsAreStale(saved, profile())).toBe(false);
    expect(sel.size).toBe(1);
  });

  it("drops the suggestions when the profile changed while going back", () => {
    const saved = profileSnapshot(profile());
    expect(suggestionsAreStale(saved, profile({ description: "Now a CRM." }))).toBe(true);
  });
});
