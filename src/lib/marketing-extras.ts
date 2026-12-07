// Extra, page-specific detail for the product and platform pages: the numbers
// each feature puts on screen, and who tends to use it. Kept separate from
// MARKETING content so the long copy file stays readable.
//
// Metric values are illustrative sample figures (the pages label them as such),
// not customer results.

export type PageMetric = { label: string; value: string; note: string };
export type PageUseCase = { title: string; body: string };

export type MarketingExtras = {
  metricsTitle: string;
  metrics: PageMetric[];
  useCasesTitle: string;
  useCases: PageUseCase[];
};

export const MARKETING_EXTRAS: Record<string, MarketingExtras> = {
  /* ---------------------------------------------------------------- product */
  "visibility-tracking": {
    metricsTitle: "What lands on your dashboard",
    metrics: [
      { label: "Visibility score", value: "62%", note: "Share of answers naming your brand" },
      { label: "Detection rate", value: "68%", note: "Checks where you were found at all" },
      { label: "Engines tracked", value: "5", note: "ChatGPT, Gemini, Claude, Perplexity, Grok" },
      { label: "Answers stored", value: "100%", note: "Every raw response kept for auditing" },
    ],
    useCasesTitle: "Who runs visibility tracking",
    useCases: [
      { title: "In-house brand teams", body: "Prove whether AI assistants recommend you, with a trend line instead of a screenshot." },
      { title: "SEO and content leads", body: "See which questions you already win, and which ones need new pages or placements." },
      { title: "Agencies", body: "Track every client brand in its own workspace and report the same metric each month." },
    ],
  },

  "rank-tracker": {
    metricsTitle: "What rank tracking records",
    metrics: [
      { label: "Average position", value: "1.7", note: "Where you land when named" },
      { label: "Top-3 rate", value: "41%", note: "Answers where you make the shortlist" },
      { label: "Position range", value: "#1 to #11+", note: "Bucketed across every answer" },
      { label: "Per engine", value: "5 scores", note: "Position is tracked separately per assistant" },
    ],
    useCasesTitle: "Where position changes the decision",
    useCases: [
      { title: "Shortlist categories", body: "When assistants name three brands, being fourth is the same as being invisible." },
      { title: "Competitive launches", body: "Watch your position move as a rival pushes reviews and comparison content." },
      { title: "Client reporting", body: "Show a position trend, not just a mention count, with the answer behind every number." },
    ],
  },

  "brand-monitoring": {
    metricsTitle: "What monitoring watches",
    metrics: [
      { label: "Mentions", value: "110", note: "Across the tracked window" },
      { label: "Positive sentiment", value: "58%", note: "How you are described when named" },
      { label: "Prompts tracked", value: "5 to 350", note: "Depending on plan" },
      { label: "Markets", value: "16", note: "Questions framed for each market" },
    ],
    useCasesTitle: "What teams monitor for",
    useCases: [
      { title: "Reputation shifts", body: "Catch when descriptions turn negative before it spreads across engines." },
      { title: "New product launches", body: "See how quickly assistants start naming a new line, and which sources taught them." },
      { title: "Category entries", body: "Track whether you appear at all in a category you are trying to enter." },
    ],
  },

  "citation-tracking": {
    metricsTitle: "What citation tracking reveals",
    metrics: [
      { label: "Your citation share", value: "8.3%", note: "Citations pointing at your domain" },
      { label: "Domains ranked", value: "Top 100", note: "Sources cited in your category" },
      { label: "Per answer", value: "Full list", note: "Every source URL stored with the answer" },
      { label: "Aliases", value: "Counted", note: "Regional domains count as yours" },
    ],
    useCasesTitle: "How teams use citations",
    useCases: [
      { title: "Digital PR targeting", body: "Pitch the sources assistants actually cite, ranked by how often they appear." },
      { title: "Content gap analysis", body: "Find comparison pages that get cited while your equivalent page does not." },
      { title: "Proving influence", body: "Show which placement preceded a rise in mentions, with dates and URLs." },
    ],
  },

  "share-of-voice": {
    metricsTitle: "What share of voice shows",
    metrics: [
      { label: "Your share", value: "23%", note: "Of all brand mentions in your set" },
      { label: "Rank in category", value: "2nd of 5", note: "Against tracked competitors" },
      { label: "Trend window", value: "7 to 90 days", note: "Period over period comparison" },
      { label: "Per engine split", value: "5 views", note: "Because share differs by assistant" },
    ],
    useCasesTitle: "Where share of voice decides budget",
    useCases: [
      { title: "Quarterly planning", body: "Set a target share for the category, then track whether the work moved it." },
      { title: "Competitive defence", body: "Spot a rival gaining share early, while it is still a content problem." },
      { title: "Board reporting", body: "One number leadership understands, with the method written down." },
    ],
  },

  "competitor-analysis": {
    metricsTitle: "What the comparison covers",
    metrics: [
      { label: "Competitors", value: "Auto-found", note: "Discovered from your domain at setup" },
      { label: "Head to head", value: "Per prompt", note: "You against them on each question" },
      { label: "Biggest gaps", value: "Ranked", note: "Sorted by how far behind you are" },
      { label: "Evidence", value: "Stored", note: "The answer that named them, kept" },
    ],
    useCasesTitle: "Questions this answers",
    useCases: [
      { title: "Who is AI recommending?", body: "See the brands assistants name in your category, including ones you do not track." },
      { title: "Where are we losing?", body: "Get the specific questions where a competitor wins and you are absent." },
      { title: "What changed?", body: "Compare periods to see whether a gap is closing or widening." },
    ],
  },

  /* -------------------------------------------------------------- platforms */
  chatgpt: {
    metricsTitle: "What you track in ChatGPT",
    metrics: [
      { label: "Mention rate", value: "72%", note: "Sample brand, last 30 days" },
      { label: "Search", value: "Web search on", note: "Answers can cite sources" },
      { label: "Position", value: "Recorded", note: "Where you sit among named brands" },
      { label: "Raw answers", value: "Stored", note: "Exact prompt and response kept" },
    ],
    useCasesTitle: "What moves ChatGPT visibility",
    useCases: [
      { title: "Well-indexed pages", body: "ChatGPT leans on clearly structured pages it can find and parse." },
      { title: "Direct answers", body: "Pages that answer the question in the first lines, in plain language." },
      { title: "Category coverage", body: "Comparison and alternatives content, not just product pages." },
    ],
  },

  gemini: {
    metricsTitle: "What you track in Gemini",
    metrics: [
      { label: "Mention rate", value: "64%", note: "Sample brand, last 30 days" },
      { label: "Search", value: "Web search on", note: "Answers can cite sources" },
      { label: "Search-linked", value: "Yes", note: "Grounded in Google's index" },
      { label: "Markets", value: "16", note: "Localised question framing" },
    ],
    useCasesTitle: "What moves Gemini visibility",
    useCases: [
      { title: "Classic SEO", body: "Index health, backlinks and structured data carry over directly here." },
      { title: "Fresh pages", body: "Recently updated, crawlable content tends to surface faster." },
      { title: "Local relevance", body: "Market-specific pages matter because answers are framed per market." },
    ],
  },

  claude: {
    metricsTitle: "What you track in Claude",
    metrics: [
      { label: "Mention rate", value: "48%", note: "Sample brand, last 30 days" },
      { label: "Search", value: "Web search on", note: "Answers can cite sources" },
      { label: "Sentiment", value: "Recorded", note: "How you are described, not just named" },
      { label: "Evidence", value: "Full answers", note: "Kept for every check" },
    ],
    useCasesTitle: "What moves Claude visibility",
    useCases: [
      { title: "Consistent publishing", body: "Claude favours established sources with a steady track record." },
      { title: "Depth over volume", body: "Thorough, accurate pages outperform thin keyword pages here." },
      { title: "Third-party credibility", body: "Independent coverage helps more than self-description." },
    ],
  },

  perplexity: {
    metricsTitle: "What you track in Perplexity",
    metrics: [
      { label: "Mention rate", value: "74%", note: "Sample brand, last 30 days" },
      { label: "Search", value: "Web search on", note: "Answers can cite sources" },
      { label: "Citations", value: "Inline", note: "Most reliable engine for source data" },
      { label: "Your domain share", value: "8.3%", note: "Of citations in the sample set" },
    ],
    useCasesTitle: "What moves Perplexity visibility",
    useCases: [
      { title: "Third-party placement", body: "Being on frequently cited review and comparison sites is the fastest lever." },
      { title: "Citable pages", body: "Specific, quotable claims with numbers get pulled into answers." },
      { title: "Source monitoring", body: "Track which domains it cites in your category, then target them." },
    ],
  },

  grok: {
    metricsTitle: "What you track in Grok",
    metrics: [
      { label: "Mention rate", value: "50%", note: "Sample brand, last 30 days" },
      { label: "Search", value: "Web search on", note: "Answers can cite sources" },
      { label: "Real-time", value: "Yes", note: "Draws on live conversation on X" },
      { label: "History", value: "Kept", note: "Every run stored and comparable" },
    ],
    useCasesTitle: "What moves Grok visibility",
    useCases: [
      { title: "Active presence on X", body: "Live conversation weighs heavily, so consistent posting matters." },
      { title: "Community advocacy", body: "Genuine discussion from real accounts, not coordinated posting." },
      { title: "Timely moments", body: "Launches and news land faster here than on other engines." },
    ],
  },
};

export function getExtras(slug: string) {
  return MARKETING_EXTRAS[slug];
}
