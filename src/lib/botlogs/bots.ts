// AI crawler classifier. Matching is on the user-agent string ONLY, so every hit is
// "unverified": a scraper can copy any user-agent. Verifying the source IP against each
// vendor's published ranges is out of scope (we never store IPs), and the UI says so.
//
// Google-Extended and Applebot-Extended are robots.txt tokens, not user agents, so they
// never appear in a log and are not listed here.

export type BotCategory = "training" | "search" | "user-action" | "other-ai";

export type BotDef = {
  /** Token to look for in the user-agent, matched case-insensitively on word boundaries. */
  token: string;
  /** Name shown in the UI (and stored). */
  name: string;
  vendor: string;
  category: BotCategory;
  /** Friendlier name for the robots.txt check (falls back to "<vendor> <kind>"). */
  label?: string;
  /** Regex source for variant suffixes that still count as this bot, e.g. "GoogleOther-Image". */
  suffix?: string;
};

export const BOTS: BotDef[] = [
  { token: "GPTBot", name: "GPTBot", vendor: "OpenAI", category: "training" , label: "OpenAI training" },
  { token: "OAI-SearchBot", name: "OAI-SearchBot", vendor: "OpenAI", category: "search" , label: "ChatGPT search" },
  { token: "ChatGPT-User", name: "ChatGPT-User", vendor: "OpenAI", category: "user-action" , label: "ChatGPT browsing" },
  { token: "ClaudeBot", name: "ClaudeBot", vendor: "Anthropic", category: "training" , label: "Claude training" },
  { token: "Claude-SearchBot", name: "Claude-SearchBot", vendor: "Anthropic", category: "search" , label: "Claude search" },
  { token: "Claude-User", name: "Claude-User", vendor: "Anthropic", category: "user-action" , label: "Claude browsing" },
  { token: "anthropic-ai", name: "anthropic-ai", vendor: "Anthropic", category: "training" },
  { token: "PerplexityBot", name: "PerplexityBot", vendor: "Perplexity", category: "search" , label: "Perplexity index" },
  { token: "Perplexity-User", name: "Perplexity-User", vendor: "Perplexity", category: "user-action" , label: "Perplexity browsing" },
  { token: "GoogleOther", name: "GoogleOther", vendor: "Google", category: "other-ai", suffix: "(?:-Image|-Video)?" },
  { token: "OAI-AdsBot", name: "OAI-AdsBot", vendor: "OpenAI", category: "other-ai", label: "OpenAI ads" },
  { token: "Claude-Web", name: "Claude-Web", vendor: "Anthropic", category: "training", label: "Claude web (legacy)" },
  { token: "Google-CloudVertexBot", name: "Google-CloudVertexBot", vendor: "Google", category: "other-ai" },
  { token: "Bytespider", name: "Bytespider", vendor: "ByteDance", category: "training" },
  { token: "meta-externalagent", name: "meta-externalagent", vendor: "Meta", category: "training" , label: "Meta AI" },
  { token: "meta-externalfetcher", name: "meta-externalfetcher", vendor: "Meta", category: "user-action" },
  { token: "FacebookBot", name: "FacebookBot", vendor: "Meta", category: "training" },
  { token: "Amazonbot", name: "Amazonbot", vendor: "Amazon", category: "search" },
  { token: "Applebot", name: "Applebot", vendor: "Apple", category: "search" },
  { token: "CCBot", name: "CCBot", vendor: "Common Crawl", category: "training" , label: "Common Crawl" },
  { token: "cohere-ai", name: "cohere-ai", vendor: "Cohere", category: "training" },
  { token: "DuckAssistBot", name: "DuckAssistBot", vendor: "DuckDuckGo", category: "user-action" },
  { token: "MistralAI-User", name: "MistralAI-User", vendor: "Mistral", category: "user-action" },
  { token: "YouBot", name: "YouBot", vendor: "You.com", category: "search" },
  { token: "Diffbot", name: "Diffbot", vendor: "Diffbot", category: "training" },
  { token: "ImagesiftBot", name: "ImagesiftBot", vendor: "Hive", category: "training" },
  { token: "Timpibot", name: "Timpibot", vendor: "Timpi", category: "training" },
  { token: "Omgilibot", name: "Omgilibot", vendor: "Webz.io", category: "training" },
  { token: "PetalBot", name: "PetalBot", vendor: "Huawei", category: "search" },
];

// "Applebot-Extended" is a robots token; "Applebot" as a user agent is Apple's search crawler.
// A token only matches when the characters on both sides are not part of a bot name, so
// "notGPTBot" and "GPTBots" do not match, but "GPTBot/1.1" and "compatible; GPTBot;" do.
const NAME_CHAR = "[A-Za-z0-9_-]";

const MATCHERS = BOTS.map((b) => ({
  def: b,
  re: new RegExp(`(?<!${NAME_CHAR})${b.token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${b.suffix ?? ""}(?!${NAME_CHAR})`, "i"),
}));

const BY_NAME = new Map(BOTS.map((b) => [b.name, b]));

export function botByName(name: string): BotDef | undefined {
  return BY_NAME.get(name);
}

/**
 * The AI crawler named in a user-agent, or null (ordinary browsers, search engines, unknown
 * bots). When a user-agent names two bots ("Perplexity-User PerplexityBot"), the one that
 * appears FIRST in the string wins; on a tie the longer token wins. So the answer does not
 * depend on the order of the BOTS list.
 */
export function classifyUserAgent(ua: string): BotDef | null {
  if (!ua) return null;
  let best: { def: BotDef; index: number; len: number } | null = null;
  for (const m of MATCHERS) {
    const hit = m.re.exec(ua);
    if (!hit) continue;
    if (!best || hit.index < best.index || (hit.index === best.index && hit[0].length > best.len)) best = { def: m.def, index: hit.index, len: hit[0].length };
  }
  return best ? best.def : null;
}

/** Label for the robots.txt check. */
export function crawlerLabel(b: BotDef): string {
  return b.label ?? `${b.vendor} ${b.category === "user-action" ? "browsing" : b.category === "other-ai" ? "AI" : b.category}`;
}

/** Human labels for the category pills. */
export const CATEGORY_LABEL: Record<BotCategory, string> = {
  training: "Training",
  search: "Search",
  "user-action": "User action",
  "other-ai": "Other AI",
};

export const CATEGORY_HELP: Record<BotCategory, string> = {
  training: "Collects pages that may be used to train models.",
  search: "Builds a search index that AI answers can cite.",
  "user-action": "Fetches a page live because a person asked an assistant about it.",
  "other-ai": "Other AI related crawlers.",
};
