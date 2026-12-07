import { describe, expect, it } from "vitest";
import { BOTS, botByName, classifyUserAgent } from "@/lib/botlogs/bots";

const UA = {
  gptbot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.1; +https://openai.com/gptbot",
  oai: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  chatgptUser: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  claude: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  perplexity: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
};

describe("AI crawler classifier", () => {
  it("names the main crawlers with vendor and category", () => {
    expect(classifyUserAgent(UA.gptbot)).toMatchObject({ name: "GPTBot", vendor: "OpenAI", category: "training" });
    expect(classifyUserAgent(UA.oai)).toMatchObject({ name: "OAI-SearchBot", category: "search" });
    expect(classifyUserAgent(UA.chatgptUser)).toMatchObject({ name: "ChatGPT-User", category: "user-action" });
    expect(classifyUserAgent(UA.claude)).toMatchObject({ name: "ClaudeBot", vendor: "Anthropic" });
    expect(classifyUserAgent(UA.perplexity)).toMatchObject({ name: "PerplexityBot", vendor: "Perplexity" });
  });

  it("does not match ordinary browsers or classic search crawlers", () => {
    expect(classifyUserAgent(UA.chrome)).toBeNull();
    expect(classifyUserAgent(UA.googlebot)).toBeNull();
    expect(classifyUserAgent("")).toBeNull();
    expect(classifyUserAgent("curl/8.4.0")).toBeNull();
  });

  it("ignores look-alike names that merely contain a token", () => {
    expect(classifyUserAgent("notGPTBot/1.0")).toBeNull();
    expect(classifyUserAgent("MyGPTBots crawler")).toBeNull();
    expect(classifyUserAgent("xClaudeBot")).toBeNull();
    expect(classifyUserAgent("GPTBot-clone/2")).toBeNull();
  });

  it("matches case-insensitively and next to punctuation", () => {
    expect(classifyUserAgent("gptbot")?.name).toBe("GPTBot");
    expect(classifyUserAgent("(compatible;ClaudeBot;)")?.name).toBe("ClaudeBot");
    expect(classifyUserAgent("Something GPTBot/1.1")?.name).toBe("GPTBot");
  });

  it("picks the specific token, not a shorter one inside it", () => {
    expect(classifyUserAgent("Claude-SearchBot/1.0")?.name).toBe("Claude-SearchBot");
    expect(classifyUserAgent("Claude-User/1.0")?.name).toBe("Claude-User");
    expect(classifyUserAgent("Perplexity-User/1.0")?.name).toBe("Perplexity-User");
    expect(classifyUserAgent("meta-externalagent/1.1")?.name).toBe("meta-externalagent");
  });

  it("lists Applebot as a user agent but not the Extended robots tokens", () => {
    expect(classifyUserAgent("Mozilla/5.0 (Applebot/0.1; +http://www.apple.com/go/applebot)")?.name).toBe("Applebot");
    expect(BOTS.some((b) => /Extended/i.test(b.token))).toBe(false);
  });

  it("has unique names and tokens", () => {
    expect(new Set(BOTS.map((b) => b.name)).size).toBe(BOTS.length);
    expect(new Set(BOTS.map((b) => b.token.toLowerCase())).size).toBe(BOTS.length);
    expect(botByName("GPTBot")?.vendor).toBe("OpenAI");
    expect(botByName("nope")).toBeUndefined();
  });
});
