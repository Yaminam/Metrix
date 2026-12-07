import type { EngineId, MarketedEngineId } from "@/lib/engines";
import { displayModelName } from "@/lib/engines/model-tiers";

export type RelatedLink = {
  href: string;
  title: string;
  subtitle: string;
  engineId?: EngineId;
};

export type TechFact = { label: string; value: string };

export type MarketingPageContent = {
  slug: string;
  kicker: string;
  eyebrow: string;
  headline: string;
  subhead: string;
  primaryCta: string;
  secondaryCta: string;
  microCopy: string;
  heroEngineFocus: EngineId;
  heroStatLabel: string;
  heroStatValue: number;
  whyTitle: string;
  whyIntro: string;
  whyPoints: string[];
  howTitle: string;
  howIntro: string;
  howSteps: { title: string; body: string }[];
  techPanel?: TechFact[];
  faq: { q: string; a: string }[];
  finalCtaTitle: string;
  finalCtaBody: string;
  related: RelatedLink[];
};

const ALL_PRODUCT_LINKS: Record<string, RelatedLink> = {
  visibility: {
    href: "/product/visibility-tracking",
    title: "AI Visibility Tracking",
    subtitle: "How often AI mentions your brand",
  },
  rank: {
    href: "/product/rank-tracker",
    title: "AI Rank Tracker",
    subtitle: "Your position inside AI answers",
  },
  monitoring: {
    href: "/product/brand-monitoring",
    title: "AI Brand Monitoring",
    subtitle: "Mentions across every AI assistant",
  },
  citations: {
    href: "/product/citation-tracking",
    title: "Citation Tracking",
    subtitle: "Which pages AI cites as sources",
  },
  sov: {
    href: "/product/share-of-voice",
    title: "AI Share of Voice",
    subtitle: "Your visibility against competitors",
  },
  competitors: {
    href: "/product/competitor-analysis",
    title: "AI Competitor Analysis",
    subtitle: "Side by side competitor comparison",
  },
};

const ALL_PLATFORM_LINKS: Record<MarketedEngineId, RelatedLink> = {
  chatgpt: { href: "/platforms/chatgpt", title: "ChatGPT visibility", subtitle: "Your brand in ChatGPT answers", engineId: "chatgpt" },
  gemini: { href: "/platforms/gemini", title: "Gemini visibility", subtitle: "Your visibility in Google Gemini", engineId: "gemini" },
  claude: { href: "/platforms/claude", title: "Claude visibility", subtitle: "Mentions in Claude's answers", engineId: "claude" },
  perplexity: { href: "/platforms/perplexity", title: "Perplexity visibility", subtitle: "Mentions in Perplexity answers", engineId: "perplexity" },
  grok: { href: "/platforms/grok", title: "Grok visibility", subtitle: "Grok mentions on X", engineId: "grok" },
};

export const PRODUCT_PAGES: Record<string, MarketingPageContent> = {
  "visibility-tracking": {
    slug: "visibility-tracking",
    kicker: "Product",
    eyebrow: "AI Visibility Tracking",
    headline: "AI visibility tracking that runs when you click Run, not a guess",
    subhead:
      "MentionIndex runs your prompt set against ChatGPT, Gemini, Claude, Perplexity and Grok, then turns every response into one visibility score per engine. So you always know how often your brand actually gets recommended, not just whether it did once.",
    primaryCta: "Start tracking free",
    secondaryCta: "See pricing",
    microCopy: "Free 7-day trial. No card required.",
    heroEngineFocus: "chatgpt",
    heroStatLabel: "Visibility score",
    heroStatValue: 68,
    whyTitle: "Why AI visibility has to be tracked, not checked once",
    whyIntro:
      "A single question typed into ChatGPT tells you what happened in one session. Tracking means running the same prompt set again and again, across every assistant your buyers actually use, so the number you see is a trend, not a coin flip.",
    whyPoints: [
      "One manual question gives you a single data point. Answers vary between sessions, so a real visibility rate only shows up once you run the same prompts repeatedly and look at the pattern.",
      "Visibility looks different per engine. A brand well known to ChatGPT can be invisible to Claude, so one blended number hides exactly where the real gap sits.",
      "Without a history to compare against, you cannot tell whether a content push, a press mention, or a model update is what actually moved your score.",
      "Most teams still track only classic search rankings. AI visibility is the equivalent metric for the channel buyers are increasingly using instead: AI assistants.",
    ],
    howTitle: "How the visibility score gets built",
    howIntro: "The same pipeline runs on every plan. Workspaces, prompts, credits and answer models change by tier.",
    howSteps: [
      {
        title: "Your prompts run against real APIs",
        body: "Every tracked prompt calls the engine's own official API directly. Nothing is scraped from a chat interface or approximated.",
      },
      {
        title: "A second pass reads the answer",
        body: "A structured extraction pass checks whether your brand was mentioned, where in the answer, in what tone, and which competitors came up alongside you.",
      },
      {
        title: "It rolls up into one score per engine",
        body: "Mention, position, and sentiment combine into a visibility percentage per engine, computed by a fixed formula in code rather than asked of the model, so it stays reproducible.",
      },
    ],
    faq: [
      {
        q: "What exactly does the visibility score measure?",
        a: "Whether your brand was mentioned in the answer, how early it appeared, and the sentiment around it, combined into one percentage per engine using a deterministic formula.",
      },
      {
        q: "How is this different from checking ChatGPT myself?",
        a: "A manual check gives you one answer at one moment. This runs your prompt set whenever you click Run and keeps a history, so you can see a trend instead of a single snapshot.",
      },
      {
        q: "Which AI engines does it cover?",
        a: "ChatGPT, Gemini, Claude, Perplexity, and Grok, each through its own official API. Every paid plan covers all five engines; the free trial covers ChatGPT.",
      },
      {
        q: "How often is my score updated?",
        a: "Only when you click Run in your dashboard. Nothing runs automatically, and each run draws on your plan's monthly credits.",
      },
      {
        q: "Can I track more than one brand?",
        a: "Yes. Each workspace tracks one brand. Pro and Advanced add workspaces (Competitor Strength), and the Agency plan covers up to 25 brands.",
      },
    ],
    finalCtaTitle: "See your AI visibility score today",
    finalCtaBody: "Set up your brand, add a few prompts, and run your first check against ChatGPT for free.",
    related: [ALL_PRODUCT_LINKS.rank, ALL_PRODUCT_LINKS.monitoring, ALL_PRODUCT_LINKS.sov, ALL_PLATFORM_LINKS.chatgpt, ALL_PLATFORM_LINKS.perplexity],
  },

  "rank-tracker": {
    slug: "rank-tracker",
    kicker: "Product",
    eyebrow: "AI Rank Tracker",
    headline: "Know your position inside AI answers, not just whether you were mentioned",
    subhead:
      "Being mentioned third in a list of five is a very different outcome from being mentioned first. AI Rank Tracker records where your brand lands in every answer, so a mention and a recommendation stop looking the same on your dashboard.",
    primaryCta: "Start tracking free",
    secondaryCta: "See pricing",
    microCopy: "Free 7-day trial. No card required.",
    heroEngineFocus: "perplexity",
    heroStatLabel: "Visibility score",
    heroStatValue: 61,
    whyTitle: "Why position inside the answer matters",
    whyIntro:
      "Most AI assistants answer product questions with a short list, not a single name. Where you land in that list changes how many people actually consider you.",
    whyPoints: [
      "Assistants typically name a handful of options per question. If you are not near the top, most people reading the answer never register your name at all.",
      "A mention buried at the end of a long answer behaves very differently from a mention that opens it. Treating every mention the same hides that difference.",
      "Position is one of the three inputs, alongside whether you were mentioned and the sentiment around it, that combine into your visibility score. Tracking it separately shows you which lever actually moved.",
      "Competitors can outrank you in an answer even when you are technically mentioned too. Position is what tells you who buyers see first.",
    ],
    howTitle: "How position gets recorded",
    howIntro: "Position is captured on every single check, for every engine you have enabled.",
    howSteps: [
      {
        title: "The full answer is kept",
        body: "Every raw response is stored, not just a summary, so position can be checked against what the model actually wrote.",
      },
      {
        title: "A structured read locates your brand",
        body: "The same extraction pass that detects a mention also records where it falls in the answer relative to other brands named.",
      },
      {
        title: "Position feeds the visibility score",
        body: "An earlier position contributes more to your visibility score than a late one, using a fixed formula so the score stays explainable.",
      },
    ],
    faq: [
      {
        q: "How is position actually detected?",
        a: "A structured extraction pass reads the full answer text and records where your brand appears relative to any competitors also named.",
      },
      {
        q: "Does position affect my visibility score?",
        a: "Yes. Position is one of three inputs, along with whether you were mentioned and the sentiment around it, combined by a fixed formula computed in code.",
      },
      {
        q: "Can I see the exact answer my position came from?",
        a: "Yes, every check keeps the full raw response, searchable by date and engine, in your run history.",
      },
      {
        q: "Does this work the same across every engine?",
        a: "The same extraction pass runs for every enabled engine, so position is comparable across ChatGPT, Gemini, Claude, Perplexity, and Grok.",
      },
    ],
    finalCtaTitle: "See where you actually rank inside AI answers",
    finalCtaBody: "Start free and see your position, not just your mention rate, on your very first check.",
    related: [ALL_PRODUCT_LINKS.visibility, ALL_PRODUCT_LINKS.competitors, ALL_PRODUCT_LINKS.sov, ALL_PLATFORM_LINKS.chatgpt, ALL_PLATFORM_LINKS.claude],
  },

  "brand-monitoring": {
    slug: "brand-monitoring",
    kicker: "Product",
    eyebrow: "AI Brand Monitoring",
    headline: "Brand monitoring built for how people ask AI assistants about you",
    subhead:
      "Every check keeps the full prompt, the full response, and a structured read of whether you were mentioned, so nothing about a run is hidden behind a single summarized number.",
    primaryCta: "Start monitoring free",
    secondaryCta: "See pricing",
    microCopy: "Free 7-day trial. No card required.",
    heroEngineFocus: "gemini",
    heroStatLabel: "Visibility score",
    heroStatValue: 61,
    whyTitle: "Why brand monitoring needs its own record",
    whyIntro:
      "A dashboard score is useful, but the moment something looks off, you need the actual conversation that produced it, not a black box.",
    whyPoints: [
      "AI answers change between sessions. A monitoring run that only stores a score, and not the underlying response, gives you nothing to investigate when a number moves.",
      "Mentions can be positive, neutral, or negative. A monitoring system that only tracks yes or no misses the tone that actually matters to a buyer reading the answer.",
      "Competitors get mentioned in the same answers you do. A monitoring record that ignores them leaves you unable to tell if you are gaining or losing ground.",
      "Every check is a real, paid API call. Monitoring should keep the result of that call, not just a derived stat, so the spend is never wasted.",
    ],
    howTitle: "How every check gets recorded",
    howIntro: "Nothing about a monitoring run is thrown away after the score is computed.",
    howSteps: [
      {
        title: "The check runs against the real API",
        body: "Your prompt goes straight to the engine's own official API. The full response text and any source citations returned are kept.",
      },
      {
        title: "A structured pass reads it",
        body: "Mention, position, sentiment, and any competitors named in the same answer are extracted and stored alongside the raw response.",
      },
      {
        title: "It lands in your run history",
        body: "Every check is grouped by the run it belonged to, with a date, an engine, and an outcome, so you can search back through exactly what happened.",
      },
    ],
    faq: [
      {
        q: "Do I see the actual AI response, or just a score?",
        a: "Both. Every check stores the full raw response text in run history, alongside the mention, position, and sentiment that were extracted from it.",
      },
      {
        q: "Does monitoring cover competitors too?",
        a: "Yes. Competitor mentions in the same answer are recorded on every check, which is what powers Share of Voice and competitor comparisons.",
      },
      {
        q: "How often does monitoring run?",
        a: "Only when you click Run in your dashboard. There are no automatic runs.",
      },
      {
        q: "Which engines are monitored?",
        a: "ChatGPT, Gemini, Claude, Perplexity, and Grok, each through its own official API, based on how many your plan allows per brand.",
      },
    ],
    finalCtaTitle: "Start monitoring your brand across AI assistants",
    finalCtaBody: "Set up your first prompts and see exactly what each engine says about you.",
    related: [ALL_PRODUCT_LINKS.visibility, ALL_PRODUCT_LINKS.citations, ALL_PRODUCT_LINKS.competitors, ALL_PLATFORM_LINKS.gemini, ALL_PLATFORM_LINKS.grok],
  },

  "citation-tracking": {
    slug: "citation-tracking",
    kicker: "Product",
    eyebrow: "Citation Tracking",
    headline: "See which pages AI actually cites when it answers about you",
    subhead:
      "When an engine grounds its answer in real sources, we keep the URLs it cited. That turns a vague sense of who gets referenced into a real list of domains you can go earn coverage on.",
    primaryCta: "Start tracking citations",
    secondaryCta: "See pricing",
    microCopy: "Free 7-day trial. No card required.",
    heroEngineFocus: "perplexity",
    heroStatLabel: "Visibility score",
    heroStatValue: 48,
    whyTitle: "Why citations are the fastest lever you have",
    whyIntro:
      "Search grounded answers are built from real pages the model read. If you can see which pages, you can see exactly where to focus.",
    whyPoints: [
      "Some engines cite sources directly. Knowing which third party pages already get cited tells you exactly where to pitch, comment, or get listed.",
      "A citation leaderboard shows you whether it is your own site, a review platform, or a forum thread doing the work of getting you recommended.",
      "Citations are counted the same way across every check, so you can see a domain climb or fall over time instead of guessing from memory.",
      "Knowing your own domain's share of citations tells you how much of your visibility is earned directly versus borrowed from other sites talking about you.",
    ],
    howTitle: "How citations are captured",
    howIntro: "Citation tracking only works where an engine actually returns source URLs, and we are direct about which ones do today.",
    howSteps: [
      {
        title: "Perplexity returns real source URLs",
        body: "Of the five engines tracked, Perplexity natively returns the URLs it grounded its answer on, with no extra scraping needed.",
      },
      {
        title: "Every citation is logged per check",
        body: "Each cited URL is stored against the prompt and check it came from, so you can trace a citation back to the exact question that produced it.",
      },
      {
        title: "It rolls up into a leaderboard",
        body: "Citations are grouped by domain and ranked, with your own domain's share broken out separately so you can see how much of it is you.",
      },
    ],
    faq: [
      {
        q: "Which engines does citation tracking work on?",
        a: "Perplexity returns real source URLs today, which is what citation tracking is built on. As other engines add grounded citations, they will be added here too.",
      },
      {
        q: "Can I see citations for my own domain specifically?",
        a: "Yes, your citation leaderboard breaks out your own domain's share of citations against every third party source cited.",
      },
      {
        q: "Does a citation always mean a positive mention?",
        a: "A citation means the engine grounded part of its answer on that page. Sentiment around your brand is tracked separately, alongside the citation.",
      },
      {
        q: "How far back can I see citation history?",
        a: "Every citation is stored against the check it came from in run history, so you can look back as far as your check history goes.",
      },
    ],
    finalCtaTitle: "See which pages are already earning you AI citations",
    finalCtaBody: "Start free and get your first citation leaderboard from a real Perplexity check.",
    related: [ALL_PRODUCT_LINKS.monitoring, ALL_PRODUCT_LINKS.visibility, ALL_PLATFORM_LINKS.perplexity, ALL_PLATFORM_LINKS.chatgpt],
  },

  "share-of-voice": {
    slug: "share-of-voice",
    kicker: "Product",
    eyebrow: "AI Share of Voice",
    headline: "Your visibility against every competitor you track, not in isolation",
    subhead:
      "A visibility score on its own does not tell you if you are winning. Share of Voice compares your mention rate against your tracked competitors, per engine, so you know exactly where you stand.",
    primaryCta: "Compare your share free",
    secondaryCta: "See pricing",
    microCopy: "Free 7-day trial. No card required.",
    heroEngineFocus: "claude",
    heroStatLabel: "Visibility score",
    heroStatValue: 47,
    whyTitle: "Why visibility only means something relative to competitors",
    whyIntro:
      "A 40 percent visibility score can be a strong lead or a distant third place. It depends entirely on what your competitors are scoring on the same prompts.",
    whyPoints: [
      "The same prompt often surfaces several brands in one answer. Share of Voice tells you what fraction of those mentions were actually you.",
      "A competitor can be gaining ground on an engine you are not watching closely, and Share of Voice is what surfaces that before it becomes a pattern.",
      "Tracking share over time shows whether a content or PR push actually moved the needle relative to competitors, not just in absolute terms.",
      "Different engines can favor different competitors entirely. Comparing share per engine, not just blended, is what shows you where the real gap is.",
    ],
    howTitle: "How share of voice gets calculated",
    howIntro: "Share of Voice is built from the same real checks every other metric uses, nothing separate to set up.",
    howSteps: [
      {
        title: "Competitors are tracked per check",
        body: "Every check records which competitors from your tracked list were also mentioned in the same answer, alongside you.",
      },
      {
        title: "Mentions are totaled per entity",
        body: "Your mention rate and each competitor's mention rate are totaled across your prompt set, per engine and over a trailing window.",
      },
      {
        title: "It becomes a share, not just a score",
        body: "Your mentions divided by total mentions across you and your competitors gives a share percentage you can track day over day.",
      },
    ],
    faq: [
      {
        q: "How do I add competitors to track?",
        a: "Add them from your brand settings. Once added, every check automatically records whether they were mentioned alongside you.",
      },
      {
        q: "Is Share of Voice the same across every engine?",
        a: "No, it is calculated per engine as well as blended, since different engines can favor different competitors on the exact same prompts.",
      },
      {
        q: "How many competitors can I track?",
        a: "There is no separate competitor limit. Add as many as are relevant, and each shows up in your Share of Voice comparison and leaderboard.",
      },
      {
        q: "Does this connect to Opportunities?",
        a: "Yes. Opportunities is built on the same competitor data and surfaces the specific prompts where a competitor is meaningfully ahead of you.",
      },
    ],
    finalCtaTitle: "See your real share of voice in AI answers",
    finalCtaBody: "Add your top competitors and get a real comparison from your first free check.",
    related: [ALL_PRODUCT_LINKS.competitors, ALL_PRODUCT_LINKS.visibility, ALL_PRODUCT_LINKS.rank, ALL_PLATFORM_LINKS.claude, ALL_PLATFORM_LINKS.gemini],
  },

  "competitor-analysis": {
    slug: "competitor-analysis",
    kicker: "Product",
    eyebrow: "AI Competitor Analysis",
    headline: "Side by side competitor comparison, built from real AI answers",
    subhead:
      "AI Competitor Analysis ranks the exact prompts where a tracked competitor is meaningfully ahead of you, so you know precisely where to focus instead of guessing from a single blended score.",
    primaryCta: "Compare competitors free",
    secondaryCta: "See pricing",
    microCopy: "Free 7-day trial. No card required.",
    heroEngineFocus: "grok",
    heroStatLabel: "Visibility score",
    heroStatValue: 33,
    whyTitle: "Why a ranked gap list beats a single comparison chart",
    whyIntro:
      "Knowing a competitor beats you overall is not actionable. Knowing which specific prompts they win, and by how much, is.",
    whyPoints: [
      "A competitor can lead you by a wide margin on one prompt and trail you on another. Averaging those together hides both signals.",
      "The prompts where the gap is largest are usually the ones worth the most content or positioning effort to close.",
      "Comparing per engine, not just blended, shows you whether a competitor's lead is real and broad or concentrated on one assistant.",
      "A ranked list of gaps turns competitor analysis into a to do list instead of a chart you look at once and forget.",
    ],
    howTitle: "How the comparison gets built",
    howIntro: "Competitor analysis runs on the same check data as everything else, ranked to surface where the gap is biggest.",
    howSteps: [
      {
        title: "Every check records competitor mentions",
        body: "Alongside whether you were mentioned, each check records which of your tracked competitors appeared in the same answer.",
      },
      {
        title: "Mention rates are compared per prompt",
        body: "Your mention rate and each competitor's mention rate on the same prompt are compared directly, not blended across your whole prompt set.",
      },
      {
        title: "The biggest gaps rise to the top",
        body: "Prompts where a competitor is well ahead of you are ranked by the size of that gap, so the most useful ones surface first.",
      },
    ],
    faq: [
      {
        q: "How many competitors can I compare against?",
        a: "Add as many tracked competitors as are relevant to your brand from your settings, no separate limit applies.",
      },
      {
        q: "What counts as a meaningful gap?",
        a: "Prompts are surfaced when your mention rate is low and a competitor's rate is significantly higher on that same prompt, so the list stays focused on real opportunities.",
      },
      {
        q: "Is this comparison per engine or blended?",
        a: "Both are available. You can see the overall gap and also which specific engine a competitor's lead is coming from.",
      },
      {
        q: "Does this update as I run more checks?",
        a: "Yes, the comparison is recalculated from your check history each time you view it, using your most recent runs.",
      },
    ],
    finalCtaTitle: "See exactly where competitors are ahead of you",
    finalCtaBody: "Start free and get your first ranked comparison against the competitors you track.",
    related: [ALL_PRODUCT_LINKS.sov, ALL_PRODUCT_LINKS.rank, ALL_PRODUCT_LINKS.monitoring, ALL_PLATFORM_LINKS.grok, ALL_PLATFORM_LINKS.chatgpt],
  },
};

type PlatformCopy = {
  name: string;
  headline: string;
  subhead: string;
  microCopy: string;
  api: string;
  cheapModel: string;
  upgradedModel: string;
  latestModel: string;
  hasCitations: boolean;
  whyPoints: string[];
  faq: { q: string; a: string }[];
  ifSearched: string;
};

const PLATFORM_COPY: Record<MarketedEngineId, PlatformCopy> = {
  chatgpt: {
    name: "ChatGPT",
    headline: "Check your brand visibility in ChatGPT whenever you need it",
    subhead:
      "MentionIndex runs your target prompts through ChatGPT, measures how often your brand comes up in its recommendations, and compares you to the competitors you track, so you know whether you are winning or losing this discovery channel.",
    microCopy: "Free trial includes ChatGPT tracking. No credit card.",
    api: "OpenAI's official Chat Completions API",
    cheapModel: displayModelName("chatgpt", "cheap"),
    upgradedModel: displayModelName("chatgpt", "upgraded"),
    latestModel: displayModelName("chatgpt", "latest"),
    hasCitations: false,
    whyPoints: [
      "ChatGPT typically names a handful of options per product question. If you are not near the top of that list, most readers never register your name.",
      "Answers can vary between sessions. A single manual check tells you what happened once, while a tracked prompt set shows you the actual pattern.",
      "Competitors may be improving how well indexed and clearly structured their pages are, quietly moving up ChatGPT's recommendations while you are watching search rankings instead.",
    ],
    faq: [
      { q: "How often does the tracker check ChatGPT?", a: "Only when you click Run in your dashboard. There are no automatic runs." },
      { q: "Can I compare my ChatGPT visibility to competitors?", a: "Yes, Share of Voice and competitor mentions are tracked on every check, per engine, including ChatGPT." },
      { q: "Does this track more than ChatGPT?", a: "Yes, the same prompt set can run across Gemini, Claude, Perplexity, and Grok as well, based on your plan." },
      { q: "How many prompts get tracked?", a: "Your plan sets a total prompt limit across your workspace, from 5 on the free trial and 50 on Starter up to 350 on Advanced." },
      { q: "Which model does the check actually call?", a: `${displayModelName("chatgpt", "cheap")} on Trial and Starter, a stronger one on Pro and the latest on Advanced (${displayModelName("chatgpt", "latest")}), through OpenAI's own API, with web search so answers can cite sources.` },
    ],
    ifSearched: "a ChatGPT visibility tracker",
  },
  gemini: {
    name: "Gemini",
    headline: "Track your visibility in Google Gemini answers, engine by engine",
    subhead:
      "MentionIndex sends your target prompts to Gemini through Google's own API, checks whether your brand gets mentioned and where, and compares that against the same prompts run on ChatGPT, Claude, Perplexity, and Grok.",
    microCopy: "Paid plans include Gemini tracking. Free trial runs on ChatGPT.",
    api: "Google's official Generative Language API",
    cheapModel: displayModelName("gemini", "cheap"),
    upgradedModel: displayModelName("gemini", "upgraded"),
    latestModel: displayModelName("gemini", "latest"),
    hasCitations: false,
    whyPoints: [
      "Gemini draws heavily on Google's own index and search linked sources, so the SEO fundamentals that help you rank in search carry over directly to how often it recommends you.",
      "A brand that ranks well in Google Search is not guaranteed to be mentioned by Gemini on the same query. Tracking the two separately shows you where they diverge.",
      "ChatGPT is the engine in this tracker's free trial, so it is the fastest way to see whether your brand shows up in AI answers at all before moving to all five engines on a paid plan.",
    ],
    faq: [
      { q: "Can I try Gemini tracking for free?", a: "The free 7-day trial runs on ChatGPT only, with one brand and five prompts, and needs no card. Gemini is included on every paid plan." },
      { q: "How does Gemini compare to ChatGPT for visibility?", a: "They are tracked and scored separately, since a brand can be well known to one and invisible to the other on the same prompt." },
      { q: "What model does the check use?", a: `${displayModelName("gemini", "cheap")} on Trial and Starter, a stronger one on Pro and the latest on Advanced (${displayModelName("gemini", "latest")}), through Google's official API, with web search so answers can cite sources.` },
      { q: "Can I add more engines later?", a: "Yes, every paid plan unlocks all five engines: ChatGPT, Gemini, Claude, Perplexity and Grok." },
    ],
    ifSearched: "a Gemini visibility tracker",
  },
  claude: {
    name: "Claude",
    headline: "See how often Claude mentions your brand in its recommendations",
    subhead:
      "MentionIndex runs your prompts through Claude's own API, checks whether your brand is mentioned, where, and in what tone, and tracks it against the same prompts run on ChatGPT, Gemini, Perplexity, and Grok.",
    microCopy: "Claude tracking included on paid plans. Start with a free ChatGPT trial.",
    api: "Anthropic's official Messages API",
    cheapModel: displayModelName("claude", "cheap"),
    upgradedModel: displayModelName("claude", "upgraded"),
    latestModel: displayModelName("claude", "latest"),
    hasCitations: false,
    whyPoints: [
      "Claude tends to favor established, consistently published sources over one off content, so a steady publishing history on your own domain builds visibility here over time.",
      "Claude's answers can differ meaningfully from ChatGPT's on the same question, so a brand strong on one can be nearly invisible on the other without anyone noticing.",
      "Sentiment matters as much as the mention itself. Tracking tells you not just if Claude names you, but whether it does so favorably.",
    ],
    faq: [
      { q: "Is Claude available on the free trial?", a: "The free trial runs on ChatGPT only. Claude tracking is available on every paid plan, alongside the other four engines." },
      { q: "What model does the check call?", a: `${displayModelName("claude", "cheap")} on Trial and Starter, a stronger one on Pro and the latest on Advanced (${displayModelName("claude", "latest")}), through Anthropic's own API, with web search so answers can cite sources.` },
      { q: "Does it track sentiment, not just mentions?", a: "Yes, every check records whether the mention read as positive, neutral, or negative, alongside the mention and its position." },
      { q: "Can I see the exact answer Claude gave?", a: "Yes, the full raw response is kept in your run history for every check, searchable by date." },
    ],
    ifSearched: "a Claude brand tracker",
  },
  perplexity: {
    name: "Perplexity",
    headline: "Track brand mentions and citation sources in Perplexity answers",
    subhead:
      "MentionIndex runs your prompts through Perplexity's own API, records whether your brand is mentioned, and keeps every source URL Perplexity actually cites, so you can see exactly which pages are earning you visibility.",
    microCopy: "Perplexity tracking included on paid plans. Start with a free ChatGPT trial.",
    api: "Perplexity's official Agent API",
    cheapModel: displayModelName("perplexity", "cheap"),
    upgradedModel: displayModelName("perplexity", "upgraded"),
    latestModel: displayModelName("perplexity", "latest"),
    hasCitations: true,
    whyPoints: [
      "Perplexity is the one engine in this tracker that natively returns the source URLs it grounded its answer on, which means citation tracking here is real, not inferred.",
      "Getting featured on frequently cited third party sites, review platforms, forums, and comparison articles, is the fastest lever for moving your Perplexity visibility.",
      "Because Perplexity grounds answers in live sources, a citation you earn today can show up in an answer almost immediately, unlike slower moving search rankings.",
    ],
    faq: [
      { q: "Does Perplexity tracking include citations?", a: "Yes, Perplexity is the only engine that natively returns source URLs today, and every one it cites is logged against the check it came from." },
      { q: "Is Perplexity available on the free trial?", a: "The free trial runs on ChatGPT only. Perplexity is available on every paid plan, alongside the other four engines." },
      { q: "What model does the check call?", a: "Perplexity Sonar on every plan, through Perplexity's own API, with web search so answers can cite sources." },
      { q: "Can I see which domains cite me the most?", a: "Yes, your citation leaderboard ranks every domain cited across your checks, including your own." },
    ],
    ifSearched: "a Perplexity visibility tracker",
  },
  grok: {
    name: "Grok",
    headline: "Track how often Grok mentions your brand on X",
    subhead:
      "MentionIndex runs your prompts through Grok's own API, checks whether your brand comes up in its answers, and tracks that alongside the same prompts run on ChatGPT, Gemini, Claude, and Perplexity.",
    microCopy: "Grok tracking included on paid plans. Start with a free ChatGPT trial.",
    api: "xAI's official Chat Completions API",
    cheapModel: displayModelName("grok", "cheap"),
    upgradedModel: displayModelName("grok", "upgraded"),
    latestModel: displayModelName("grok", "latest"),
    hasCitations: false,
    whyPoints: [
      "Grok draws on real time conversation on X, so an active, engaged presence there can move visibility here faster than the slower moving fundamentals that matter on other engines.",
      "Grok's answers can lean toward a different set of brands than ChatGPT or Claude surface on the same question, which only shows up if you track it separately.",
      "As more people ask Grok product questions directly inside X, a brand with no visibility there is invisible to a growing audience that never leaves the app.",
    ],
    faq: [
      { q: "Is Grok available on the free trial?", a: "The free trial runs on ChatGPT only. Grok is available on every paid plan, alongside the other four engines." },
      { q: "What model does the check call?", a: `${displayModelName("grok", "cheap")} on Trial and Starter and ${displayModelName("grok", "latest")} on Pro and Advanced, through xAI's own API, with web search so answers can cite sources.` },
      { q: "Does Grok tracking include citations?", a: "Not yet. Perplexity is currently the only engine that natively returns source URLs for citation tracking." },
      { q: "How does Grok compare to the other engines I track?", a: "It shows up as its own row in your Visibility and Share of Voice pages, so you can see exactly how it differs from ChatGPT, Gemini, Claude, and Perplexity." },
    ],
    ifSearched: "a Grok visibility tracker",
  },
};

function buildPlatformPage(id: MarketedEngineId): MarketingPageContent {
  const c = PLATFORM_COPY[id];
  const related = Object.values(ALL_PLATFORM_LINKS)
    .filter((l) => l.engineId !== id)
    .concat([ALL_PRODUCT_LINKS.visibility, ALL_PRODUCT_LINKS.competitors]);

  const techPanel: TechFact[] = [
    { label: "Model used", value: c.cheapModel === c.latestModel ? `${c.cheapModel} on every plan, with web search on so answers can cite sources` : `${c.cheapModel} on Starter, ${c.upgradedModel} on Pro, ${c.latestModel} on Advanced, with web search on` },
    { label: "How we call it", value: `Direct requests to ${c.api}. Nothing is scraped from a chat interface.` },
    {
      label: "What we parse",
      value: c.hasCitations
        ? "Brand mentions, position in the answer, sentiment, competitor mentions, and the source URLs cited"
        : "Brand mentions, position in the answer, sentiment, and any competitors named alongside you",
    },
    { label: "Update frequency", value: "Only when you click Run in your dashboard. There are no automatic runs." },
  ];

  return {
    slug: id,
    kicker: "AI Platforms",
    eyebrow: `${c.name} Visibility`,
    headline: c.headline,
    subhead: c.subhead,
    primaryCta: `Track your ${c.name} visibility free`,
    secondaryCta: "See plans",
    microCopy: c.microCopy,
    heroEngineFocus: id,
    heroStatLabel: "Visibility score",
    heroStatValue: 68,
    whyTitle: `Why ${c.name} visibility matters for your brand`,
    whyIntro: "People ask AI assistants for product recommendations every day. Here is what that means in practice.",
    whyPoints: c.whyPoints,
    howTitle: `How the tracker checks ${c.name}`,
    howIntro: `Every ${c.name} check runs through the same pipeline as the other four engines, so the scores stay comparable.`,
    howSteps: [
      { title: "Your prompt runs against the real API", body: `Each tracked prompt calls ${c.api} directly, using a cost-efficient model with web search.` },
      { title: "The answer is read for signal", body: "A structured extraction pass checks for a brand mention, where it falls in the answer, and the sentiment around it." },
      { title: "It becomes part of your score", body: `Results are combined into your ${c.name} visibility score and compared against the same prompts run on the other engines you track.` },
    ],
    techPanel,
    faq: c.faq,
    finalCtaTitle: `Start tracking ${c.name} visibility today`,
    finalCtaBody: `See how often ${c.name} mentions your brand, logged and compared over time instead of checked once and forgotten.`,
    related,
  };
}

export const PLATFORM_PAGES: Record<string, MarketingPageContent> = {
  chatgpt: buildPlatformPage("chatgpt"),
  gemini: buildPlatformPage("gemini"),
  claude: buildPlatformPage("claude"),
  perplexity: buildPlatformPage("perplexity"),
  grok: buildPlatformPage("grok"),
};

export function getPlatformSearchLine(id: string): string {
  return PLATFORM_COPY[id as MarketedEngineId]?.ifSearched ?? "an AI visibility tracker";
}

/** How a check reaches each engine: the official API and the model on each tier. */
export function getPlatformFacts(id: MarketedEngineId): { api: string; cheapModel: string; upgradedModel: string; latestModel: string } {
  const { api, cheapModel, upgradedModel, latestModel } = PLATFORM_COPY[id];
  return { api, cheapModel, upgradedModel, latestModel };
}
