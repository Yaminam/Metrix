// Seeds realistic dummy data for the Nike brand so every dashboard page has
// something to render during UI/UX work. Writes a manifest of every inserted
// id (plus the settings it changed) so cleanup-nike-dummy.mjs can undo it all.
// Run from the project root: node <this file> <manifest path>
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const manifestPath = process.argv[2];
if (!manifestPath) throw new Error("usage: node seed-nike-dummy.mjs <manifest path>");

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    }),
);
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const PROJECT_ID = "b46e1a3d-59fd-4d95-a2ab-24687dca627e";
const SEED_TAG = "dummy-ui-data-2026-09-14";
const ENGINES = ["chatgpt", "gemini", "claude", "perplexity", "grok"];

// Deterministic RNG so reruns produce the same shape of data.
let rngState = 20260914;
function rand() {
  rngState |= 0;
  rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function must(label, promise) {
  const { data, error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

const manifest = {
  seedTag: SEED_TAG,
  projectId: PROJECT_ID,
  createdAt: new Date().toISOString(),
  original: {},
  inserted: { prompts: [], competitors: [], projectEngines: [], checks: [], fanout: [], opportunities: [], improvementPlans: [], domainAliases: [] },
};
// Save progress even if a later step fails, so cleanup can still undo it.
const saveManifest = () => writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

try {
  const project = await must("load project", sb.from("projects").select("id, brand_name, check_frequency_hours").eq("id", PROJECT_ID).single());
  const existingEngines = await must("load engines", sb.from("project_engines").select("engine_id, model_tier").eq("project_id", PROJECT_ID));
  const existingPrompts = await must("load prompts", sb.from("prompts").select("id, text").eq("project_id", PROJECT_ID));
  const existingCompetitors = await must("load competitors", sb.from("competitors").select("id, name").eq("project_id", PROJECT_ID));
  manifest.original = {
    checkFrequencyHours: project.check_frequency_hours,
    projectEngines: existingEngines,
  };
  saveManifest();

  // ── Competitors ────────────────────────────────────────────────────────
  const newCompetitors = [
    { name: "New Balance", website: "newbalance.com", description: "Athletic footwear and apparel brand known for running and lifestyle sneakers." },
    { name: "Lululemon", website: "lululemon.com", description: "Technical athletic apparel for yoga, running and training." },
  ].filter((c) => !existingCompetitors.some((e) => e.name === c.name));
  if (newCompetitors.length) {
    const rows = await must(
      "insert competitors",
      sb.from("competitors").insert(newCompetitors.map((c) => ({ ...c, project_id: PROJECT_ID }))).select("id, name"),
    );
    manifest.inserted.competitors.push(...rows.map((r) => r.id));
    saveManifest();
  }
  const competitorNames = [...existingCompetitors.map((c) => c.name), ...newCompetitors.map((c) => c.name)];

  // ── Engines: enable all five for richer charts ─────────────────────────
  const missingEngines = ENGINES.filter((id) => !existingEngines.some((e) => e.engine_id === id));
  if (missingEngines.length) {
    await must(
      "insert project engines",
      sb.from("project_engines").insert(missingEngines.map((engine_id) => ({ project_id: PROJECT_ID, engine_id }))),
    );
    manifest.inserted.projectEngines.push(...missingEngines);
    saveManifest();
  }

  // ── Prompts: top up to 10 across categories ────────────────────────────
  const extraPrompts = [
    { category: "Comparison", text: "How do the top athletic footwear brands compare on durability?" },
    { category: "Pricing", text: "Are premium running shoes worth the higher price?" },
    { category: "Use case", text: "What's the best athletic apparel brand for everyday gym workouts?" },
    { category: "Reputation", text: "Which sportswear brands have the best reputation for quality?" },
    { category: "Buying guide", text: "What should I look for when buying basketball shoes?" },
  ].slice(0, Math.max(0, 10 - existingPrompts.length));
  if (extraPrompts.length) {
    const rows = await must(
      "insert prompts",
      sb.from("prompts").insert(extraPrompts.map((p) => ({ ...p, project_id: PROJECT_ID, is_active: true }))).select("id, text"),
    );
    manifest.inserted.prompts.push(...rows.map((r) => r.id));
    saveManifest();
  }
  const allPrompts = await must("reload prompts", sb.from("prompts").select("id, text").eq("project_id", PROJECT_ID));

  // ── Answer generation ──────────────────────────────────────────────────
  const BRAND = project.brand_name;
  const BLURBS = {
    Nike: "the category leader, with standout cushioning tech like Air Zoom and ZoomX and a deep range from road running to lifestyle.",
    Adidas: "strong on comfort thanks to Boost and Lightstrike foams, plus a big lifestyle and football lineup.",
    Puma: "good value and increasingly competitive performance shoes such as the Velocity and Deviate lines.",
    "Under Armour": "focused on training gear and moisture-wicking apparel, popular with gym-goers.",
    "New Balance": "known for supportive fits and wide sizing, with well-reviewed running shoes like the Fresh Foam range.",
    Lululemon: "premium technical apparel for yoga and training, now expanding into footwear.",
  };
  // How likely each engine is to mention the brand, before the upward trend.
  const ENGINE_BASE = { chatgpt: 0.62, gemini: 0.55, claude: 0.48, perplexity: 0.7, grok: 0.36 };
  const COMPETITOR_BASE = { Adidas: 0.66, Puma: 0.4, "Under Armour": 0.33, "New Balance": 0.37, Lululemon: 0.26 };
  const CITATION_COUNT = { chatgpt: [0, 2], gemini: [2, 4], claude: [0, 1], perplexity: [3, 6], grok: [1, 3] };
  const COST = { chatgpt: 0.0006, gemini: 0.0003, claude: 0.0021, perplexity: 0.0012, grok: 0.0008 };
  const SOURCES = [
    { url: "https://www.runnersworld.com/gear/a20865766/best-running-shoes/", title: "The Best Running Shoes of 2026, Tested" },
    { url: "https://www.nike.com/running", title: "Nike Running Shoes & Gear" },
    { url: "https://www.reddit.com/r/RunningShoeGeeks/", title: "r/RunningShoeGeeks" },
    { url: "https://www.gq.com/story/best-sneakers", title: "The Best Sneakers You Can Buy Right Now" },
    { url: "https://www.forbes.com/sites/sportsmoney/athletic-brands", title: "The World's Most Valuable Sports Brands" },
    { url: "https://en.wikipedia.org/wiki/Nike,_Inc.", title: "Nike, Inc. - Wikipedia" },
    { url: "https://www.adidas.com/us/running", title: "Adidas Running Shoes" },
    { url: "https://www.footlocker.com/category/shoes.html", title: "Shop Shoes | Foot Locker" },
    { url: "https://hypebeast.com/footwear", title: "Footwear News & Releases | Hypebeast" },
    { url: "https://www.amazon.com/best-sellers-athletic-shoes", title: "Amazon Best Sellers: Athletic Shoes" },
    { url: "https://www.consumerreports.org/running-shoes/", title: "Best Running Shoes Ratings | Consumer Reports" },
    { url: "https://www.newbalance.com/running/", title: "New Balance Running" },
  ];

  function visibilityScore(mentioned, position, sentiment) {
    if (!mentioned) return 0;
    const positionScore = position ? Math.max(100 - (position - 1) * 25, 10) : 50;
    const mult = sentiment === "positive" ? 1.0 : sentiment === "negative" ? 0.6 : 0.85;
    return Math.round(positionScore * mult * 100) / 100;
  }

  function buildAnswer(promptText, mentionedBrands, sentiment) {
    const intro = pick([
      "Here are some of the strongest options right now:",
      "It depends on what you prioritize, but these brands come up most often:",
      "A few brands consistently stand out:",
    ]);
    const list = mentionedBrands.map((b, i) => `${i + 1}. **${b}** — ${BLURBS[b] ?? "a well-regarded option in this category."}`).join("\n");
    const tone =
      sentiment === "negative"
        ? `\n\nSome reviewers note ${BRAND} pricing has crept up and sizing can run narrow, so try before you buy.`
        : sentiment === "positive"
          ? `\n\n${BRAND} is usually the safest pick if you want proven technology and wide availability.`
          : "";
    const outro = "\n\nThe best choice comes down to fit, the kind of training you do, and your budget.";
    return `${intro}\n\n${list || "There isn't a single standout brand; comparing fit and reviews is the best approach."}${tone}${outro}`;
  }

  // ── Checks: 10 runs over the last 30 days ──────────────────────────────
  const daysAgo = [28, 25, 22, 19, 16, 13, 10, 7, 4, 1];
  const now = Date.now();
  let checkRows = [];
  let resultRows = [];

  daysAgo.forEach((d, runIndex) => {
    const runAt = new Date(now - d * 24 * 3600 * 1000);
    runAt.setUTCHours(9, 0, 0, 0);
    const runAtIso = runAt.toISOString();
    const batchId = randomUUID();
    const trend = (runIndex / (daysAgo.length - 1)) * 0.14; // brand visibility climbs over the month

    for (const prompt of allPrompts) {
      for (const engine of ENGINES) {
        const checkId = randomUUID();
        const mentioned = chance(Math.min(0.95, ENGINE_BASE[engine] + trend));
        const competitorMentions = Object.fromEntries(
          competitorNames.map((name) => [name, chance(COMPETITOR_BASE[name] ?? 0.3)]),
        );
        const ranked = shuffle([
          ...(mentioned ? [BRAND] : []),
          ...competitorNames.filter((n) => competitorMentions[n]),
        ]);
        // Leaders tend to be listed first: nudge the brand up when present.
        if (mentioned && chance(0.55)) {
          ranked.splice(ranked.indexOf(BRAND), 1);
          ranked.splice(Math.floor(rand() * Math.min(2, ranked.length + 1)), 0, BRAND);
        }
        const position = mentioned ? ranked.indexOf(BRAND) + 1 : null;
        const sentiment = mentioned ? (chance(0.6) ? "positive" : chance(0.8) ? "neutral" : "negative") : null;
        const [minCit, maxCit] = CITATION_COUNT[engine];
        const citations = shuffle(SOURCES).slice(0, minCit + Math.floor(rand() * (maxCit - minCit + 1)));
        const text = buildAnswer(prompt.text, ranked, sentiment);

        checkRows.push({
          id: checkId,
          prompt_id: prompt.id,
          engine_id: engine,
          status: "success",
          cost_usd: Number((COST[engine] * (0.8 + rand() * 0.4)).toFixed(5)),
          raw_response: { text, citations, seed: SEED_TAG },
          locale_country: "US",
          run_at: runAtIso,
          run_batch_id: batchId,
          completed_at: new Date(runAt.getTime() + 4000 + Math.floor(rand() * 9000)).toISOString(),
        });
        resultRows.push({
          check_id: checkId,
          mentioned,
          position,
          sentiment,
          citations,
          competitor_mentions: competitorMentions,
          visibility_score: visibilityScore(mentioned, position, sentiment),
        });
      }
    }
  });

  // Insert in chunks to stay well under request size limits.
  for (let i = 0; i < checkRows.length; i += 100) {
    const chunk = checkRows.slice(i, i + 100);
    await must("insert checks", sb.from("checks").insert(chunk));
    manifest.inserted.checks.push(...chunk.map((c) => c.id));
    saveManifest();
  }
  for (let i = 0; i < resultRows.length; i += 100) {
    await must("insert check_results", sb.from("check_results").insert(resultRows.slice(i, i + 100)));
  }

  // ── Query fan-out ──────────────────────────────────────────────────────
  const FANOUT = [
    "best running shoes 2026 reviews",
    "most comfortable sneakers for all-day wear",
    "running shoe brands ranked by durability",
    "athletic shoes worth the money",
    "top sportswear brands for beginners",
    "where to buy authentic running shoes online",
  ];
  const fanoutRows = allPrompts.flatMap((p) =>
    shuffle(FANOUT).slice(0, 4).map((sub_query) => ({ prompt_id: p.id, sub_query })),
  );
  const insertedFanout = await must("insert fanout", sb.from("prompt_fanout_queries").insert(fanoutRows).select("id"));
  manifest.inserted.fanout.push(...insertedFanout.map((r) => r.id));
  saveManifest();

  // ── Opportunities + improvement plan ───────────────────────────────────
  const oppPrompts = shuffle(allPrompts).slice(0, 3);
  const oppRows = oppPrompts.map((p, i) => ({
    prompt_id: p.id,
    competitor_name: ["Adidas", "New Balance", "Puma"][i],
    summary: [
      "Adidas is named first in most answers to this question, while Nike appears lower or not at all.",
      "New Balance is recommended for comfort and fit, a framing Nike rarely wins in these answers.",
      "Puma shows up as the value pick; Nike isn't mentioned when budget is part of the question.",
    ][i],
    likely_reason: [
      "Cited review sites highlight Adidas Boost comfort, and those pages rank prominently for this query.",
      "Fit-focused guides and forums cite New Balance's wide sizing; Nike's pages don't address fit directly.",
      "Budget round-ups list Puma models with clear prices; Nike's comparable models aren't covered in them.",
    ][i],
    recommended_action: [
      "Publish a comparison page on cushioning technology and pitch it to the running review sites AI engines cite.",
      "Add sizing and fit guidance to key product pages and seed it in running community discussions.",
      "Get Nike's value-priced models into budget buying guides with explicit price points.",
    ][i],
    evidence_count: 6 + i * 2,
    cost_usd: 0.0021,
  }));
  const insertedOpps = await must("insert opportunities", sb.from("opportunity_analyses").insert(oppRows).select("id"));
  manifest.inserted.opportunities.push(...insertedOpps.map((r) => r.id));
  saveManifest();

  const plan = await must(
    "insert improvement plan",
    sb
      .from("improvement_plans")
      .insert({
        project_id: PROJECT_ID,
        summary:
          "Nike is visible in most general recommendation answers but loses ground on comfort, fit and budget questions, where competitors are better covered by the sources AI engines cite.",
        actions: [
          "Create an in-depth cushioning technology comparison page and promote it to running publications.",
          "Add clear sizing and fit guidance to top running shoe product pages.",
          "Secure placements for value-priced models in budget buying guides.",
          "Encourage verified reviews on retailer sites that engines like Perplexity cite often.",
          "Refresh Wikipedia-cited facts and press pages so answers use current product names.",
        ],
        cost_usd: 0.0034,
      })
      .select("id")
      .single(),
  );
  manifest.inserted.improvementPlans.push(plan.id);
  saveManifest();

  // ── Brand settings ─────────────────────────────────────────────────────
  const aliases = await must(
    "insert domain aliases",
    sb
      .from("project_domain_aliases")
      .upsert(
        ["jordan.com", "converse.com"].map((domain) => ({ project_id: PROJECT_ID, domain })),
        { onConflict: "project_id,domain", ignoreDuplicates: true },
      )
      .select("id"),
  );
  manifest.inserted.domainAliases.push(...(aliases ?? []).map((r) => r.id));
  await must("set check frequency", sb.from("projects").update({ check_frequency_hours: 24 }).eq("id", PROJECT_ID));
  manifest.changedCheckFrequency = true;
  saveManifest();

  console.log(
    `seeded: ${checkRows.length} checks (${daysAgo.length} runs), ${resultRows.length} results, ` +
      `${manifest.inserted.prompts.length} prompts, ${manifest.inserted.competitors.length} competitors, ` +
      `${manifest.inserted.projectEngines.length} engines, ${insertedFanout.length} fan-out queries, ` +
      `${insertedOpps.length} opportunities, 1 improvement plan, ${manifest.inserted.domainAliases.length} domain aliases`,
  );
  console.log(`manifest: ${manifestPath}`);
} catch (err) {
  saveManifest();
  console.error("SEED FAILED:", err.message);
  console.error(`partial manifest saved to ${manifestPath}; run the cleanup script to undo`);
  process.exit(1);
}
