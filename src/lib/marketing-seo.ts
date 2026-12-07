// Answer-first copy and keywords for the product and platform pages.
//
// `question` + `answer` are the AEO/GEO payload: the page leads with the exact
// question it answers and a short, self-contained answer an assistant can quote
// without needing the rest of the page. The same answer is mirrored into the
// page's JSON-LD (`abstract`) and into its meta description where it fits.
//
// Keep every answer factual about what the product does. No results claims.

export type PageSeo = {
  /** The question this page exists to answer, used as a visible heading. */
  question: string;
  /** Self-contained answer, written to survive being quoted on its own. */
  answer: string;
  /** Supporting facts, each one a standalone, quotable statement. */
  facts: string[];
  keywords: string[];
};

export const MARKETING_SEO: Record<string, PageSeo> = {
  /* ---------------------------------------------------------------- product */
  "visibility-tracking": {
    question: "What is AI visibility tracking?",
    answer:
      "AI visibility tracking measures how often AI assistants name your brand when someone asks a question in your category. MentionIndex runs your prompts through ChatGPT, Gemini, Claude, Perplexity and Grok on their official APIs, then reports the share of answers that mentioned you, where you ranked in each one, how you were described, and which sources the assistant cited.",
    facts: [
      "The visibility score is the share of tracked answers that mention your brand, over the window you select.",
      "Detection rate, average position and top-3 rate are reported separately, so one score never hides the detail.",
      "Every check stores the exact prompt and the full response, so any number can be opened and audited.",
      "Five assistants are tracked, and each one is scored on its own because visibility differs sharply between them.",
    ],
    keywords: [
      "AI visibility tracking",
      "AI search visibility",
      "track brand mentions in AI",
      "ChatGPT brand visibility",
      "generative engine optimization",
      "AI visibility score",
    ],
  },

  "rank-tracker": {
    question: "How do you track your rank in AI answers?",
    answer:
      "An AI rank tracker records where your brand appears inside an assistant's answer, not just whether it appears. MentionIndex reads the order brands are named in each response and stores your position per prompt, per engine and per run, so you can see whether you are the first recommendation or the fifth.",
    facts: [
      "Position is captured per answer and bucketed from #1 through #11 or lower.",
      "Rank is tracked separately for each assistant, because the same brand often ranks differently across them.",
      "Average position and top-3 rate are trended over 7, 30 or 90 days.",
      "The answer that produced each position is stored alongside it, so a ranking claim can always be checked.",
    ],
    keywords: [
      "AI rank tracker",
      "AI answer ranking",
      "ChatGPT ranking",
      "LLM rank tracking",
      "AI position tracking",
      "brand position in AI answers",
    ],
  },

  "brand-monitoring": {
    question: "What is AI brand monitoring?",
    answer:
      "AI brand monitoring watches how assistants describe your brand over time, not just how often they mention it. MentionIndex records every mention across five assistants with its sentiment, the position it appeared in, and the sources behind it, so a change in how you are described shows up as a trend rather than a surprise.",
    facts: [
      "Each mention is classified by sentiment, so tone is tracked as well as volume.",
      "Monitoring covers ChatGPT, Gemini, Claude, Perplexity and Grok from one set of prompts.",
      "Prompts can be framed for any of 16 markets, so answers reflect how the question is asked locally.",
      "Raw responses are retained, which makes it possible to see exactly what changed between two runs.",
    ],
    keywords: [
      "AI brand monitoring",
      "monitor brand in ChatGPT",
      "AI mention tracking",
      "brand sentiment in AI answers",
      "LLM brand monitoring",
      "AI reputation monitoring",
    ],
  },

  "citation-tracking": {
    question: "How do you find out which sources AI cites about your brand?",
    answer:
      "Citation tracking records the URLs an assistant used to build its answer. MentionIndex stores every cited source per response, ranks the domains that appear most often in your category, and separates the ones that point at your own site from the third-party pages doing the work for you.",
    facts: [
      "Every source URL returned with an answer is stored against that answer.",
      "Domains are ranked by how often they are cited across your tracked prompts.",
      "Citations to your own domain, including regional aliases you configure, are counted as yours.",
      "Perplexity returns the most complete citation data; coverage varies by assistant, and the app shows which engine each citation came from.",
    ],
    keywords: [
      "AI citation tracking",
      "which sources does AI cite",
      "Perplexity citations",
      "AI source tracking",
      "cited by AI assistants",
      "GEO citations",
    ],
  },

  "share-of-voice": {
    question: "What is AI share of voice?",
    answer:
      "AI share of voice is your portion of all brand mentions across the answers you track. MentionIndex counts every brand named in each response, including competitors you did not add yourself, and reports your share of that total per engine and over time.",
    facts: [
      "Share of voice is calculated from the brands actually named in tracked answers, not from an estimate.",
      "Competitors are discovered from your domain at setup, and you can add or remove any of them.",
      "Share is broken out per assistant, because a brand can lead in one engine and be absent in another.",
      "Period-over-period comparison uses the same prompt set, so a change in share reflects the answers and not a change in method.",
    ],
    keywords: [
      "AI share of voice",
      "share of voice in AI search",
      "competitor share of voice",
      "AI visibility vs competitors",
      "LLM share of voice",
      "brand share in AI answers",
    ],
  },

  "competitor-analysis": {
    question: "How do you compare your brand to competitors in AI answers?",
    answer:
      "AI competitor analysis puts your brand next to the rivals assistants actually recommend, question by question. MentionIndex records which competitors were named in every answer, ranks the prompts where you lose by the widest margin, and keeps the response that named them as evidence.",
    facts: [
      "Competitors are auto-discovered from your domain during setup and can be edited at any time.",
      "Head-to-head comparison is done per prompt, so you can see the specific questions where a rival wins.",
      "Gaps are ranked by size, which turns the comparison into an ordered list of work.",
      "Brands the assistant names that you never added are surfaced too, which is often how a new rival is first spotted.",
    ],
    keywords: [
      "AI competitor analysis",
      "competitor tracking in AI search",
      "compare brands in ChatGPT answers",
      "AI competitive intelligence",
      "competitor visibility AI",
      "AI benchmarking",
    ],
  },

  /* -------------------------------------------------------------- platforms */
  chatgpt: {
    question: "How do you track your brand's visibility in ChatGPT?",
    answer:
      "You track ChatGPT visibility by running the questions your buyers ask through the OpenAI API and recording what comes back. MentionIndex does that for you, storing whether ChatGPT named your brand, in what position, how it described you, and which sources it used, so the result is a trend line instead of a screenshot.",
    facts: [
      "Checks run through OpenAI's official API, not by scraping the chat app.",
      "Starter runs GPT-4o mini, Pro runs GPT-4o and Advanced runs GPT-6.1 Sol, all with web search, and every check records which model answered.",
      "The exact prompt and the full response are stored for every check.",
      "ChatGPT is scored separately from the other assistants, because its answers draw on a different mix of sources.",
    ],
    keywords: [
      "ChatGPT brand visibility",
      "track brand in ChatGPT",
      "ChatGPT SEO",
      "ChatGPT rank tracking",
      "OpenAI brand monitoring",
      "appear in ChatGPT answers",
    ],
  },

  gemini: {
    question: "How do you track your brand's visibility in Google Gemini?",
    answer:
      "Gemini visibility tracking measures how often Google's assistant names your brand in answers, and where you sit among the brands it recommends. MentionIndex runs your prompts through the Gemini API and records mentions, position, sentiment and sources for each run.",
    facts: [
      "Checks use Google's official Gemini API.",
      "Trial and Starter run Gemini Flash-Lite, Pro runs Gemini Flash and Advanced runs Gemini 3.8 Flash.",
      "Gemini answers are grounded in Google's index, so classic SEO signals tend to carry over to this engine most directly.",
      "Prompts can be framed for any of 16 markets, which matters more here than on most engines.",
    ],
    keywords: [
      "Gemini brand visibility",
      "track brand in Google Gemini",
      "Gemini AI SEO",
      "Google AI visibility",
      "Gemini rank tracking",
      "AI Overviews visibility",
    ],
  },

  claude: {
    question: "How do you track your brand's visibility in Claude?",
    answer:
      "Claude visibility tracking records whether Anthropic's assistant names your brand when asked a question in your category, and how it characterises you when it does. MentionIndex runs your prompts through the Claude API and stores the mention, the position, the sentiment and the full answer.",
    facts: [
      "Checks use Anthropic's official API.",
      "Trial and Starter run Claude Haiku 4.5, Pro runs Claude Sonnet 5 and Advanced runs Claude Opus 5.5.",
      "Sentiment is recorded on every mention, so the way Claude describes you is tracked alongside whether it named you.",
      "Full answers are retained for every check, which makes wording changes between runs visible.",
    ],
    keywords: [
      "Claude brand visibility",
      "track brand in Claude",
      "Anthropic Claude SEO",
      "Claude AI monitoring",
      "Claude rank tracking",
      "mentioned by Claude",
    ],
  },

  perplexity: {
    question: "How do you track your brand's visibility in Perplexity?",
    answer:
      "Perplexity visibility tracking measures how often the answer engine names your brand and, just as importantly, which pages it cites to justify the answer. MentionIndex runs your prompts through the Perplexity API and stores mentions, position and the full citation list for every response.",
    facts: [
      "Checks use Perplexity's official API.",
      "Checks run Perplexity's Sonar model with live web search and keep every cited source.",
      "Perplexity returns inline citations, which makes it the most reliable engine for source data.",
      "Cited domains are ranked across your prompt set, which turns the citation list into a digital PR target list.",
    ],
    keywords: [
      "Perplexity brand visibility",
      "track brand in Perplexity",
      "Perplexity citations",
      "Perplexity SEO",
      "answer engine optimization",
      "cited by Perplexity",
    ],
  },

  grok: {
    question: "How do you track your brand's visibility in Grok?",
    answer:
      "Grok visibility tracking records how xAI's assistant answers questions in your category, including how live conversation on X shapes what it says about you. MentionIndex runs your prompts through the Grok API and stores mentions, position, sentiment and sources for each run.",
    facts: [
      "Checks use xAI's official API.",
      "Trial and Starter run Grok 4.3; Pro and Advanced run Grok 4.7.",
      "Grok draws on real-time conversation on X, so its answers move faster than the other assistants.",
      "Every run is stored and comparable, which is what makes a fast-moving engine readable over time.",
    ],
    keywords: [
      "Grok brand visibility",
      "track brand in Grok",
      "xAI Grok monitoring",
      "Grok AI search",
      "X AI visibility",
      "Grok rank tracking",
    ],
  },
};

export function getPageSeo(slug: string): PageSeo | undefined {
  return MARKETING_SEO[slug];
}
