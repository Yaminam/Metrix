// The landing page FAQ. Kept in its own module so the page component and
// the home page JSON-LD read from one source and can never drift apart.

export const LANDING_FAQ: { q: string; a: string }[] = [
  {
    q: "What is AI search visibility?",
    a: "How often AI assistants name your brand when someone asks a question in your category, plus where you rank in that answer, how you're described, and which sources the assistant used. Traditional rank tracking can't see any of it.",
  },
  {
    q: "Which AI engines and models do you check?",
    a: "ChatGPT (OpenAI), Gemini (Google), Claude (Anthropic), Perplexity and Grok (xAI). Trial and Starter run each engine's fast model, Pro steps up to a stronger model and Advanced runs the latest (GPT-6.1 Sol, Claude Opus 5.5, Gemini 3.8 Flash, Grok 4.7, Perplexity Sonar). Every check records which model answered.",
  },
  {
    q: "Do you scrape the chat apps?",
    a: "No. Every check goes through the provider's official API, and we store the exact prompt and the full response, so you can always open the answer behind a score.",
  },
  {
    q: "How is the visibility score calculated?",
    a: "It's the share of answers that mention your brand, across the prompts and engines you track in the selected window. Detection rate, average position and top-3 rate are reported separately, so one number never hides the detail.",
  },
  {
    q: "How often do checks run?",
    a: "Only when you click Run. Nothing runs automatically, so you never spend credits you did not choose to spend. Each plan includes a monthly credit allowance that covers a few full runs or more smaller ones.",
  },
  {
    q: "Can I track competitors?",
    a: "Yes. Competitors are auto-discovered from your domain during setup, and you can add or remove any of them. Every check records which competitors were mentioned, powering share of voice and opportunities.",
  },
  {
    q: "Can I compare competitors fairly?",
    a: "Yes. You and your competitors are measured against the same prompts, engines and time window, so the comparison isn't stacking your best month against their worst.",
  },
  {
    q: "Does this match what I see in ChatGPT or Gemini's consumer app?",
    a: "Not exactly. We call each provider's official API with a fixed prompt set, not the consumer chat app, so results are a consistent sample rather than a live mirror of what any one person sees in their own chat history.",
  },
  {
    q: "Can my agency access the account?",
    a: "Yes. Orgs support owner, admin and member roles, so you can give your agency direct access, or share a permission-controlled report link instead if you'd rather not hand over the account.",
  },
  {
    q: "Does improved visibility prove ROI?",
    a: "Visibility is one input, not a revenue metric. We report what we observe in sampled AI answers; connecting that to pipeline or revenue is a judgment call for your team, not a number we compute for you.",
  },
  {
    q: "Which markets are supported?",
    a: "16: the US, UK, Canada, Australia, India, Germany, France, Spain, Italy, Netherlands, Brazil, Mexico, Singapore, UAE, South Africa and Japan. Prompts are phrased for the market you pick.",
  },
  {
    q: "Can I export reports for clients?",
    a: "Yes: a branded, print-ready PDF per brand, plus CSV exports for brand summary, prompt details, citations and competitors, over 7, 30 or 90 days.",
  },
  {
    q: "What do I get on the free trial?",
    a: "Seven days, one brand, five prompts on ChatGPT, and 20 credits to run them by hand, with the full dashboard. No card required.",
  },
];

