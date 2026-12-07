// Editorial content for the blog. Written for search engines *and* answer
// engines: every H2 is a real question, each one opens with a short, quotable
// answer, and each post carries FAQs that feed FAQPage structured data.

export type BlogSection = {
  /** Question-shaped heading, used as the anchor and in the table of contents. */
  heading: string;
  /** 40-60 word direct answer, the paragraph an assistant is most likely to quote. */
  answer: string;
  body?: string[];
  list?: { title: string; body: string }[];
  quote?: string;
};

export type BlogPost = {
  slug: string;
  title: string;
  /** Meta description, kept under 160 characters. */
  description: string;
  /** One-sentence definition shown in the "In short" box and used for answer extraction. */
  inShort: string;
  category: "Fundamentals" | "Strategy" | "Playbook" | "Measurement";
  published: string;
  updated: string;
  readingMinutes: number;
  keywords: string[];
  takeaways: string[];
  sections: BlogSection[];
  faq: { q: string; a: string }[];
  related: { href: string; label: string }[];
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "what-is-ai-search-visibility",
    title: "What is AI search visibility? A practical guide for brands",
    description:
      "AI search visibility is how often ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand in answers. Here is how it works and how to measure it.",
    inShort:
      "AI search visibility is the share of AI assistant answers that mention your brand for the questions your customers actually ask, plus where you rank and how you are described in those answers.",
    category: "Fundamentals",
    published: "2026-09-02",
    updated: "2026-09-14",
    readingMinutes: 7,
    keywords: [
      "AI search visibility",
      "AI brand monitoring",
      "ChatGPT brand mentions",
      "generative engine optimization",
      "AI rank tracking",
    ],
    takeaways: [
      "Visibility is measured per question and per engine, not as one site-wide score.",
      "A mention is not the same as a recommendation: position and sentiment change the outcome.",
      "Assistants ground answers in sources, so citation share is the lever most teams can move first.",
      "Because answers vary between runs, visibility only means something as a rate across repeated checks.",
    ],
    sections: [
      {
        heading: "What does AI search visibility actually measure?",
        answer:
          "It measures the share of AI answers that name your brand for a defined set of questions. For each answer you record three things: whether the brand appeared, where it ranked among the brands named, and how it was described. Aggregated across questions and engines, that becomes a visibility rate.",
        body: [
          "Classic rank tracking asks one question: where does this URL sit on a results page. An assistant does not return a page of links. It returns one synthesised answer that names a handful of brands, usually with a sentence of reasoning for each.",
          "So the unit of measurement changes. Instead of a position for a keyword, you track a mention rate for a question, on a specific engine, over a window of time. The same question asked twice can return slightly different wording, which is why single spot checks are close to meaningless.",
        ],
        list: [
          { title: "Mention rate", body: "The percentage of answers naming your brand. This is the headline visibility number." },
          { title: "Position", body: "Where the brand lands in the list of brands named. First pick and fourth mention are very different outcomes." },
          { title: "Sentiment", body: "Whether the description is positive, neutral or negative, which decides if a mention helps you." },
          { title: "Citations", body: "The domains the assistant leaned on, which tells you where the answer was really sourced." },
        ],
      },
      {
        heading: "Why can't I use my existing SEO tools for this?",
        answer:
          "SEO tools index pages and positions on search results. They cannot see inside a generated answer, which brands it named, in what order, or which sources it used. Even when an assistant browses the web, its answer is assembled, not ranked, so there is no position to scrape.",
        body: [
          "There is a second, harder problem: reproducibility. Search results are relatively stable for a given query and location. Assistant answers vary between runs, and vary more between models. A number you cannot reproduce is not a metric, it is an anecdote.",
          "That is why measurement has to be built on repeated checks through the providers' APIs, with every raw answer stored. If you cannot open the answer behind a score, you cannot defend the score to a client.",
        ],
      },
      {
        heading: "How do AI assistants decide which brands to name?",
        answer:
          "Each assistant grounds answers differently. Some lean on a live web index, some on frequently cited third-party sources, some on their training data, and one leans on real-time social conversation. Those differences are why one brand can be strong on one engine and invisible on another.",
        list: [
          { title: "Index-grounded", body: "Gemini leans on Google's index and Search-linked sources, so classic SEO fundamentals carry over directly." },
          { title: "Citation-first", body: "Perplexity cites sources inline, so being present on frequently cited review and comparison sites moves visibility fastest." },
          { title: "Structure-friendly", body: "ChatGPT favours well-indexed, clearly structured pages that answer a question directly, in plain language." },
          { title: "Consistency-weighted", body: "Claude tends to favour established, consistently published sources over one-off content." },
          { title: "Real-time social", body: "Grok pulls from live conversation on X, where an active presence moves the needle faster than a blog post." },
        ],
      },
      {
        heading: "How do you measure it without guessing?",
        answer:
          "Pick the questions your buyers ask, run them on a schedule through official APIs, and store every response. Then compute mention rate, average position, sentiment and cited domains per engine. Compare periods rather than single runs, and keep the raw answers for auditing.",
        body: [
          "A workable starting set is ten to fifty questions per brand, covering the intents that lead to purchase: recommendations, comparisons, alternatives, best-of lists, buying guides, pricing, use cases and reputation.",
          "Localisation matters more than people expect. \"Best running shoes\" asked from the United States and from Germany can return a different brand list, so the market you frame the question for is part of the measurement.",
        ],
        quote:
          "If a number cannot be traced back to a stored answer, treat it as marketing, not measurement.",
      },
      {
        heading: "What should you do with the data?",
        answer:
          "Work the gaps, not the average. Find the questions where a competitor is named and you are not, check which domains the assistant cited for those answers, and earn a place in those sources. Then re-run the same questions to confirm the change.",
        body: [
          "The fastest wins usually sit in citation share rather than on your own site. If three review sites are cited constantly in your category and you appear on none, that is a concrete, reviewable task for a content or PR team.",
          "The slower, compounding work is publishing pages that answer the exact questions being asked, in plain language, with the specifics assistants like to quote: numbers, comparisons, and clear criteria.",
        ],
      },
    ],
    faq: [
      {
        q: "Is AI search visibility the same as SEO?",
        a: "No. SEO optimises for position on a results page. AI search visibility measures whether an assistant names your brand inside a generated answer, where it ranks among the brands named, and which sources it used to decide.",
      },
      {
        q: "How often should I check AI visibility?",
        a: "Because answers vary between runs, weekly or daily checks across a fixed question set give a usable trend. A single check tells you almost nothing; a rate across dozens of checks is a metric you can act on.",
      },
      {
        q: "Which AI engines matter most?",
        a: "It depends on your audience, but the practical set today is ChatGPT, Gemini, Claude, Perplexity and Grok. Track them separately: strength on one engine does not predict strength on another.",
      },
      {
        q: "Can I improve AI visibility without changing my website?",
        a: "Often yes. Assistants frequently cite third-party sources such as review sites, forums and comparison articles, so earning placement in those sources can raise visibility before any on-site change ships.",
      },
    ],
    related: [
      { href: "/blog/geo-vs-seo-vs-aeo", label: "GEO vs SEO vs AEO: what actually differs" },
      { href: "/product/visibility-tracking", label: "AI visibility tracking" },
      { href: "/platforms/chatgpt", label: "Track your brand in ChatGPT" },
    ],
  },

  {
    slug: "geo-vs-seo-vs-aeo",
    title: "GEO vs SEO vs AEO: what actually differs (and what to do about it)",
    description:
      "SEO ranks pages, AEO wins the answer box, GEO gets your brand named by AI assistants. Here is how the three differ and how to work on all three at once.",
    inShort:
      "SEO optimises for position in a list of links, AEO optimises to be the extracted answer on a search page, and GEO optimises to be named and cited inside an AI assistant's generated answer.",
    category: "Strategy",
    published: "2026-09-05",
    updated: "2026-09-14",
    readingMinutes: 6,
    keywords: [
      "GEO vs SEO",
      "generative engine optimization",
      "answer engine optimization",
      "AEO",
      "AI content strategy",
    ],
    takeaways: [
      "The three disciplines share inputs but optimise for different outputs: a rank, a snippet, a mention.",
      "GEO success is measured as a mention rate per engine, not as a single position.",
      "Structured, specific, comparison-friendly content serves all three at once.",
      "Third-party citations matter more in GEO than in classic SEO.",
    ],
    sections: [
      {
        heading: "What is the difference between SEO, AEO and GEO?",
        answer:
          "SEO aims for a high position in a list of links. AEO aims to be the block of text a search engine extracts as the answer. GEO aims for your brand to be named, described well, and cited inside an answer written by an AI assistant.",
        list: [
          { title: "SEO", body: "Unit of success: a ranking position for a query. Measured per URL, per keyword, per location." },
          { title: "AEO", body: "Unit of success: being the extracted answer, featured snippet or people-also-ask response." },
          { title: "GEO", body: "Unit of success: being named inside a generated answer, ideally first and with a positive description." },
        ],
      },
      {
        heading: "Do the same tactics work for all three?",
        answer:
          "Partly. Clear structure, plain language and specific facts help everywhere. The difference is emphasis: GEO rewards being quotable and being cited by sources the model trusts, while SEO rewards crawlability, links and intent coverage on your own domain.",
        body: [
          "A page written to rank often buries the answer under an introduction. A page written for answer and generative engines states the answer in the first two sentences, then supports it. That single habit change tends to help all three at once.",
          "The second habit is specificity. Assistants quote sentences containing concrete criteria, numbers and comparisons, because they are easy to attribute and hard to hallucinate.",
        ],
      },
      {
        heading: "Why does citation share matter so much in GEO?",
        answer:
          "Most assistants ground answers in sources, then summarise. If the sources cited for your category never mention you, the summary will not either. Improving which third-party pages mention you often moves visibility faster than editing your own site.",
        body: [
          "This reverses a familiar instinct. In SEO, your own domain is the primary lever. In GEO, your own domain is one source among many, and frequently not the most cited one in a category.",
          "Practically, that means tracking which domains an assistant cites when it answers your key questions, then treating the top of that list as a placement target for digital PR, reviews and comparison content.",
        ],
      },
      {
        heading: "How do you measure GEO progress?",
        answer:
          "Track a fixed question set per market, run it repeatedly on each engine, and record mention rate, position, sentiment and cited domains. Compare periods, not single answers, and keep the raw responses so any number can be traced back to its source.",
        quote:
          "If your GEO report cannot show the sentence that mentioned the brand, it is not a report, it is a guess.",
      },
      {
        heading: "Where should a team start?",
        answer:
          "Start with the questions that decide purchases, not the ones with the biggest search volume. Measure them across engines, find the gaps where competitors are named and you are not, and work the citations behind those specific answers first.",
        list: [
          { title: "Week one", body: "Define twenty buying-intent questions per market and baseline them across engines." },
          { title: "Week two", body: "List the domains cited in the answers you lose. Rank them by how often they appear." },
          { title: "Ongoing", body: "Earn placement in those sources, publish direct answers on your own site, and re-run the same question set." },
        ],
      },
    ],
    faq: [
      {
        q: "Is GEO replacing SEO?",
        a: "No. Search traffic still exists and still converts. GEO adds a second surface where buyers form shortlists, so most teams run both, using the same content foundations with different success metrics.",
      },
      {
        q: "What does AEO stand for?",
        a: "Answer engine optimization: optimising content so a search engine extracts it as the direct answer, for example in a featured snippet or a voice result.",
      },
      {
        q: "Does schema markup help with GEO?",
        a: "It helps machines parse your page, which supports the search index many assistants draw on. It is not a shortcut to being named in an answer, but it rarely hurts and is cheap to add.",
      },
    ],
    related: [
      { href: "/blog/what-is-ai-search-visibility", label: "What is AI search visibility?" },
      { href: "/blog/how-to-get-cited-by-ai-assistants", label: "How to get cited by AI assistants" },
      { href: "/product/citation-tracking", label: "Citation tracking" },
    ],
  },

  {
    slug: "how-to-get-cited-by-ai-assistants",
    title: "How to get cited by AI assistants: a source-first playbook",
    description:
      "AI assistants ground answers in sources. This playbook shows how to find the domains they cite in your category and earn a place among them.",
    inShort:
      "To get cited by an AI assistant, find the domains it already cites when answering your category's questions, earn placement or mentions on those domains, and publish directly quotable answers on your own site.",
    category: "Playbook",
    published: "2026-09-09",
    updated: "2026-09-14",
    readingMinutes: 8,
    keywords: [
      "get cited by ChatGPT",
      "Perplexity citations",
      "AI citation tracking",
      "digital PR for AI search",
      "GEO playbook",
    ],
    takeaways: [
      "Citations are observable: record the domains behind every answer, then target the recurring ones.",
      "Review sites, comparison articles and forums dominate citation lists in most consumer categories.",
      "Your own domain should answer the question in the first two sentences, in plain language.",
      "Re-run the same questions after changes, otherwise you cannot attribute any improvement.",
    ],
    sections: [
      {
        heading: "Which sources do AI assistants actually cite?",
        answer:
          "It varies by engine and category, but the recurring pattern is third-party over first-party: independent review sites, comparison articles, community forums and established publications, with brand domains appearing less often than marketers expect.",
        body: [
          "Perplexity is the clearest case because it cites inline, but the others show similar grounding behaviour when they browse. Track it per question rather than assuming: the cited set for \"best X for beginners\" is often different from \"X vs Y\".",
        ],
      },
      {
        heading: "How do you find the citation targets for your category?",
        answer:
          "Run your buying-intent questions on each engine, capture the URLs returned with each answer, then count domains by frequency. The top ten recurring domains are your placement shortlist, ordered by how often the assistant leans on them.",
        list: [
          { title: "Capture", body: "Store every citation URL with the question and engine that produced it." },
          { title: "Aggregate", body: "Count by domain across the window to separate one-off links from consistent sources." },
          { title: "Compare", body: "Check which of those domains mention competitors but not you. That gap is the brief." },
        ],
      },
      {
        heading: "What actually earns a placement on those sources?",
        answer:
          "The same things that earn editorial coverage anywhere: a product that fits the category the writer is covering, specific claims they can verify, available imagery and specs, and a real person to respond quickly. Paid placements rarely hold up over time.",
        body: [
          "Practical order of work: fix the factual basics that reviewers need, pitch the recurring sources with a clear angle, and make sure your own comparison pages are accurate enough to be quoted as a reference.",
          "Community sources deserve particular care. Being discussed in a forum thread is genuinely influential in some categories, but astroturfing is both against most platform rules and easy to spot. Earn it or leave it.",
        ],
      },
      {
        heading: "How should your own pages be written?",
        answer:
          "Put the answer first. State the claim in the opening two sentences, then support it with criteria, numbers and comparisons. Use question-shaped headings, keep paragraphs short, and avoid burying specifics inside marketing language.",
        list: [
          { title: "Answer-first", body: "The first 40 to 60 words should stand alone as a complete answer." },
          { title: "Specific", body: "Concrete numbers and criteria are easier to quote and attribute than adjectives." },
          { title: "Comparative", body: "Honest comparisons get cited, including against competitors, because they answer the real question." },
          { title: "Maintained", body: "Dates and updates matter: assistants favour sources that look current and consistently published." },
        ],
      },
      {
        heading: "How long does it take to see a change?",
        answer:
          "Citation-driven changes can appear within days on engines that browse live, while training-influenced changes take much longer. Treat the browsing engines as your fast feedback loop and re-run the same question set after every placement.",
        quote:
          "Measure the same questions before and after. Without a baseline, a rise in mentions is indistinguishable from noise.",
      },
    ],
    faq: [
      {
        q: "Can I pay to appear in AI answers?",
        a: "Not directly in the answers themselves. Paid placements on sites that assistants cite can influence sourcing, but the effect depends on whether those sources remain cited, so it is not a reliable substitute for earned coverage.",
      },
      {
        q: "Does my blog help if nobody links to it?",
        a: "It can, because some engines index and quote pages directly, but citation share usually moves faster through third-party sources. Do both: publish quotable answers and earn placement where the assistants already look.",
      },
      {
        q: "How do I know which page earned a mention?",
        a: "Store the citation URLs alongside each answer. When a mention appears, you can see which source the assistant used, rather than guessing based on timing.",
      },
    ],
    related: [
      { href: "/blog/what-is-ai-search-visibility", label: "What is AI search visibility?" },
      { href: "/platforms/perplexity", label: "Track your brand in Perplexity" },
      { href: "/product/citation-tracking", label: "Citation tracking" },
    ],
  },

  {
    slug: "measure-ai-share-of-voice",
    title: "How to measure share of voice in AI answers",
    description:
      "Share of voice in AI answers compares how often assistants name you against your competitors. Here is a method that survives scrutiny from a client.",
    inShort:
      "AI share of voice is your brand's portion of all brand mentions across a fixed set of questions and engines, measured over a time window rather than from single answers.",
    category: "Measurement",
    published: "2026-09-12",
    updated: "2026-09-14",
    readingMinutes: 6,
    keywords: [
      "AI share of voice",
      "competitor analysis AI search",
      "brand mentions ChatGPT",
      "AI visibility benchmarking",
    ],
    takeaways: [
      "Define the competitor set before you measure, or the denominator moves under you.",
      "Report share of voice next to mention rate: one is relative, the other absolute.",
      "Segment by engine and by question intent, because averages hide the actionable gaps.",
      "Keep the raw answers so any disputed number can be checked in seconds.",
    ],
    sections: [
      {
        heading: "What is share of voice in AI answers?",
        answer:
          "It is the proportion of brand mentions that belong to you across a defined question set, engine set and time window. If assistants named brands 400 times and 92 of those were yours, your share of voice is 23 percent for that window.",
        body: [
          "The number only means something when the inputs are fixed. Change the questions, the competitor list or the engines, and the percentage moves without anything changing in the real world.",
        ],
      },
      {
        heading: "How do you choose the competitor set?",
        answer:
          "Start with the brands assistants already name in your category, not the ones on your internal battlecard. Run your questions, collect every brand mentioned, and keep the recurring names. Then add any strategic competitors you want tracked deliberately.",
        list: [
          { title: "Discovered", body: "Brands the assistants name repeatedly. These define the real competitive set." },
          { title: "Declared", body: "Brands your business considers competitors, tracked even if assistants rarely name them." },
          { title: "Excluded", body: "Retailers and marketplaces, unless you are one, since they distort the denominator." },
        ],
      },
      {
        heading: "Why segment by engine and intent?",
        answer:
          "Because the aggregate hides the work. A brand can hold 30 percent share on one engine and 5 percent on another, or be strong in comparison questions but absent from best-of lists. The segment level is where a specific action becomes obvious.",
        body: [
          "Intent segmentation is often more useful than engine segmentation for content teams. Losing the \"alternatives to\" questions calls for different work than losing the \"best for beginners\" questions.",
        ],
      },
      {
        heading: "What makes a share of voice report credible?",
        answer:
          "Three things: a fixed, published method; period-over-period comparison rather than single snapshots; and the ability to open the raw answer behind any number. Without the third, the report cannot survive a sceptical question.",
        quote:
          "A client will eventually ask which answer produced a number. Have it ready, with the prompt, the engine and the date.",
      },
      {
        heading: "How often should it be reported?",
        answer:
          "Monthly for stakeholders, weekly for the team doing the work. Run checks more often than you report, so each reported number is an average across many answers rather than a single run that happened to land on reporting day.",
      },
    ],
    faq: [
      {
        q: "Is share of voice better than mention rate?",
        a: "They answer different questions. Mention rate tells you how visible you are in absolute terms; share of voice tells you how visible you are relative to competitors. Report both, because one can rise while the other falls.",
      },
      {
        q: "How many questions do I need for a reliable number?",
        a: "Enough to cover your buying intents in each market, typically dozens rather than a handful, run repeatedly. Reliability comes from repetition across a fixed set, not from a large one-off sample.",
      },
      {
        q: "Should retailers count as competitors?",
        a: "Usually not. If an assistant names a marketplace as a place to buy, that is a different signal from naming a competing brand. Track them separately or exclude them so the denominator stays meaningful.",
      },
    ],
    related: [
      { href: "/product/share-of-voice", label: "AI share of voice" },
      { href: "/product/competitor-analysis", label: "AI competitor analysis" },
      { href: "/blog/geo-vs-seo-vs-aeo", label: "GEO vs SEO vs AEO" },
    ],
  },
  {
    slug: "choose-prompts-to-track-ai-visibility",
    title: "How to choose prompts to track for AI visibility",
    description:
      "Pick the questions worth tracking in AI answers by topic, persona and intent. A practical way to build a prompt set you can measure week after week.",
    inShort:
      "A good AI visibility prompt set is a fixed list of real buying questions, grouped by topic, written from the point of view of each buyer persona, and balanced across intents such as recommendation, comparison and alternatives.",
    category: "Measurement",
    published: "2026-09-26",
    updated: "2026-09-26",
    readingMinutes: 7,
    keywords: [
      "AI visibility prompts",
      "which prompts to track",
      "prompt research for AI search",
      "AI search topics and personas",
      "buying intent prompts",
    ],
    takeaways: [
      "Start from the questions buyers ask, not from your keyword list.",
      "Group prompts into topics so a score can be read per theme, not only as one number.",
      "Write each question the way a specific persona would ask it, then keep the wording fixed.",
      "Balance intents. A set made only of branded questions will overstate your visibility.",
    ],
    sections: [
      {
        heading: "What makes a prompt worth tracking?",
        answer:
          "A prompt is worth tracking when a real buyer would type it into an assistant while deciding what to buy, and when the answer could plausibly name a brand. Vague questions and questions with one factual answer rarely produce brand lists, so they tell you little.",
        body: [
          "Good prompts are specific enough to have a shortlist as their answer. \"Best CRM for a 10-person agency in India\" produces a list of brands. \"What is a CRM\" produces a definition.",
          "Keep the wording fixed once you choose it. Changing the words between runs changes the question, so a trend built on edited prompts is not a trend.",
        ],
      },
      {
        heading: "How do topics help?",
        answer:
          "Topics are the themes your category is asked about, such as pricing, integrations or a specific use case. Grouping prompts by topic lets you see that you are strong on one theme and absent on another, which a single site-wide score would hide.",
        body: [
          "Start with four to eight topics that match how buyers describe the problem, not how your product is organised. A topic named after an internal feature is usually a sign the list was built from the inside out.",
          "MentionIndex lets you group prompts under topics, so the ranking and share-of-voice views can be read theme by theme.",
        ],
      },
      {
        heading: "How do personas change the questions?",
        answer:
          "Different buyers ask about the same category in different words. A founder asks about cost and speed, a marketing lead asks about reporting, and an agency asks about managing several clients. Writing prompts per persona covers the real spread of questions.",
        list: [
          { title: "The budget owner", body: "Asks about price, value, alternatives and what is included." },
          { title: "The day-to-day user", body: "Asks about features, ease of setup and how it compares for a specific task." },
          { title: "The evaluator", body: "Asks about security, data protection, integrations and vendor reliability." },
        ],
      },
      {
        heading: "Which intents should a prompt set cover?",
        answer:
          "Cover the intents that lead to a purchase: recommendation (\"best X for Y\"), comparison (\"X vs Y\"), alternatives (\"alternative to X\"), use case (\"how to do Z with X\") and reputation (\"is X good\"). Include a few branded prompts, but keep them a minority.",
        body: [
          "Branded prompts, where your name is already in the question, almost always mention you. They are useful as a sanity check, but if they dominate the set, your average visibility will look better than it is for buyers who do not know you yet.",
          "A workable starting set is ten to fifty prompts per brand. That is enough to show a pattern without making every run expensive.",
        ],
      },
      {
        heading: "How do you keep a prompt set useful over time?",
        answer:
          "Review it every quarter. Add prompts for new products, markets and competitors, retire ones that never produce a brand list, and keep the rest unchanged so the trend stays comparable. Mark the few prompts that matter most as priority so you can run them more often.",
        body: [
          "MentionIndex supports priority prompts on every paid plan, so you can run your most important questions more often than the full set.",
        ],
      },
    ],
    faq: [
      {
        q: "How many prompts should I track per brand?",
        a: "Ten to fifty is a workable range. Fewer than ten is too noisy to read, and a very large set costs more to run without adding much insight early on.",
      },
      {
        q: "Should I track branded prompts?",
        a: "A few, as a sanity check. Keep them a small share of the set, because a question that already contains your name will usually mention you.",
      },
      {
        q: "Can I change prompt wording later?",
        a: "You can, but treat a rewritten prompt as a new prompt. Editing the words between runs changes the question, so it breaks the trend line for that prompt.",
      },
      {
        q: "Do I need different prompts for different AI engines?",
        a: "No. Use the same prompts on every engine so the results are comparable, then read the scores per engine.",
      },
    ],
    related: [
      { href: "/blog/what-is-ai-search-visibility", label: "What is AI search visibility?" },
      { href: "/blog/measure-ai-share-of-voice", label: "How to measure share of voice in AI answers" },
      { href: "/product/visibility-tracking", label: "AI visibility tracking" },
    ],
  },
  {
    slug: "what-is-llms-txt",
    title: "What is llms.txt and does your site need one?",
    description:
      "llms.txt is a proposed plain-text file that lists a site's key pages for AI systems. Here is what it is, what it is not, and whether to publish one.",
    inShort:
      "llms.txt is a proposed convention: a plain-text Markdown file at the root of a site that summarises what the site is and links to its most useful pages, written for AI systems to read. It is not a standard that every assistant honours.",
    category: "Playbook",
    published: "2026-09-26",
    updated: "2026-09-26",
    readingMinutes: 5,
    keywords: [
      "llms.txt",
      "what is llms.txt",
      "llms.txt for SEO",
      "AI crawler files",
      "robots.txt and llms.txt",
    ],
    takeaways: [
      "llms.txt is a proposal, not a guaranteed ranking or citation factor.",
      "It is a short Markdown file at /llms.txt: a summary plus links to your best pages.",
      "It does not replace robots.txt, which controls crawler access.",
      "It is cheap to publish and keep current, so many sites add one, but do not expect it to move results on its own.",
    ],
    sections: [
      {
        heading: "What is llms.txt?",
        answer:
          "llms.txt is a plain-text file, written in Markdown, placed at the root of a website. It gives a short description of the site and lists links to the pages most useful to a language model, so a system reading it does not have to work that out from navigation and scripts.",
        body: [
          "The idea is similar in spirit to a sitemap, but written for reading rather than for crawling. A sitemap lists every URL. An llms.txt file lists the few that matter, with a sentence about each.",
        ],
      },
      {
        heading: "Do AI assistants actually use it?",
        answer:
          "There is no guarantee. llms.txt is a proposed convention, and we are not aware of a published commitment from the major assistants that they read it for ranking or citations. Treat it as low-cost groundwork, not as a lever you can measure on its own.",
        body: [
          "If you publish one, watch your own results rather than assume an effect. The reliable way to know whether anything changed is to track how often assistants name and cite your brand before and after.",
        ],
      },
      {
        heading: "How is it different from robots.txt and sitemap.xml?",
        answer:
          "robots.txt says which crawlers may fetch which paths. sitemap.xml lists all indexable URLs for search engines. llms.txt is a short, human-readable summary and reading list. They do different jobs, and llms.txt does not grant or block access.",
        list: [
          { title: "robots.txt", body: "Access rules for crawlers, including AI crawlers such as GPTBot and ClaudeBot." },
          { title: "sitemap.xml", body: "A complete machine-readable list of the URLs you want indexed." },
          { title: "llms.txt", body: "A short curated summary and set of links for AI systems to read." },
        ],
      },
      {
        heading: "What should an llms.txt file contain?",
        answer:
          "A title, a one or two sentence description of what the site is, and grouped links to your most useful pages, each with a short note. Keep it factual and current, and generate it from your real page list so it never drifts.",
        body: [
          "MentionIndex publishes its own llms.txt at /llms.txt. It is generated per request, so new blog posts and comparison pages are listed without a redeploy.",
          "To check whether your own site is set up for AI crawlers, including robots.txt access and llms.txt, use the free AI visibility checker at /tools/ai-visibility-checker.",
        ],
      },
    ],
    faq: [
      {
        q: "Is llms.txt an official standard?",
        a: "No. It is a community proposal. Adoption varies and no assistant is guaranteed to read it, so it should not be treated as a ranking factor.",
      },
      {
        q: "Will llms.txt make ChatGPT mention my brand?",
        a: "Not by itself. Assistants decide what to mention from many signals, including the sources they can retrieve. Track your brand's mentions to see whether any change helps.",
      },
      {
        q: "Should I block AI crawlers instead?",
        a: "That is a business decision. Blocking crawlers in robots.txt can stop them fetching your pages, which can reduce how often you are cited. If you want to be cited, allow them.",
      },
      {
        q: "Where does the file go?",
        a: "At the root of your domain, so it is served at yourdomain.com/llms.txt, as plain text.",
      },
    ],
    related: [
      { href: "/blog/how-to-run-an-ai-visibility-audit", label: "How to run an AI visibility audit" },
      { href: "/blog/how-to-get-cited-by-ai-assistants", label: "How to get cited by AI assistants" },
      { href: "/tools/ai-visibility-checker", label: "Free AI visibility checker" },
    ],
  },
  {
    slug: "ai-search-visibility-for-indian-brands",
    title: "AI search visibility for Indian brands: where to start",
    description:
      "How Indian brands get named by ChatGPT, Gemini, Claude, Perplexity and Grok: India-market prompts, local sources, regional aliases and measuring results.",
    inShort:
      "For Indian brands, AI search visibility means being named by AI assistants when buyers in India ask about your category, which depends on India-market questions, local sources, often more than one language, and counting your regional domains correctly.",
    category: "Strategy",
    published: "2026-10-04",
    updated: "2026-10-12",
    readingMinutes: 8,
    keywords: [
      "AI search visibility India",
      "AI visibility India",
      "generative engine optimization India",
      "ChatGPT brand mentions India",
      "AI SEO India",
      "track AI answers India",
      "GEO India",
    ],
    takeaways: [
      "Frame prompts for the Indian market, in the wording, cities and rupee budgets your buyers use.",
      "Local sources, marketplaces, directories and review sites often shape the answers.",
      "Count your regional domains and brand aliases as yours, or your mention rate will be understated.",
      "Competitors named for India can differ from the global ones, so track the brands assistants actually name.",
      "Measure per market and per engine, with repeated runs, and act on the gaps.",
    ],
    sections: [
      {
        heading: "Why is AI search visibility different in India?",
        answer:
          "Assistants draw on the sources they can read for a market. For India that often means local directories, marketplaces, news and review sites, so the brands named can differ from the global ones. Customers also ask in different languages and phrasings, which changes what comes back.",
        body: [
          "A global brand ranking well in the United States can be missing for Indian questions, and a strong local brand can outrank it. Test the Indian market directly rather than assuming.",
          "That is why MentionIndex lets you frame prompts for any of 16 markets. For Indian brands the first step is to frame the set for India and keep it fixed. We do not claim any engine treats India in a particular way: run the same prompts and read the answers.",
        ],
      },
      {
        heading: "Which questions should Indian brands test?",
        answer:
          "Test questions in the words your Indian customers use: category questions, city or region qualifiers, price-sensitive questions and comparisons with local competitors. Include English and, where relevant, Hindi or Hinglish phrasings. Keep the wording fixed so results can be compared over time.",
        body: [
          "\"Best accounting software for a small business in Pune under 5,000 rupees a month\" is a more realistic question than a generic global one.",
        ],
        list: [
          { title: "Category and city", body: "Best X in Bengaluru, X company in Pune. Include a city or state only where buyers really do, such as for services and retail." },
          { title: "Price and value", body: "Affordable X for small business, X pricing in India. Use rupees and the ranges your buyers quote, and mention GST when it changes the decision." },
          { title: "Local comparisons", body: "A vs B for Indian teams, alternatives available in India." },
          { title: "Language", body: "Use the English your buyers type. If they search in Hinglish or another language, add a few prompts in it and read those answers separately." },
        ],
      },
      {
        heading: "Which local sources matter?",
        answer:
          "Look at which websites assistants cite for Indian questions: business directories, marketplaces, review platforms, news outlets and industry sites. A profile or mention on those sources can matter more than editing your own site, so list the domains cited most and plan placements.",
        body: [
          "Keep business names, addresses and descriptions consistent across these sources. Inconsistent details make it harder for an assistant to describe you correctly.",
        ],
      },
      {
        heading: "What should you fix on your own site first?",
        answer:
          "Make sure AI crawlers can reach your pages, add clear titles and descriptions, answer customer questions directly with FAQ sections, state prices and terms plainly including tax, and publish an up-to-date about and contact page. These are low-cost basics that help every engine.",
        body: [
          "If you sell in India, say so clearly: currency, tax treatment, support hours and delivery or service areas. Specific local facts make you quotable for local questions.",
        ],
      },
      {
        heading: "How do regional domains and aliases affect the count?",
        answer:
          "Many Indian brands run more than one domain, such as a .in site and a .com site, or trade under a short name and a legal name. If the tool only recognises one, mentions and citations to the others are missed. Configure every alias so all of them count as you.",
        body: [
          "In MentionIndex, citations to your own domain, including regional aliases you configure, are counted as yours. Brand names are matched deterministically against the answer text, so a spelling you have listed will be recognised.",
        ],
      },
      {
        heading: "Who are your competitors in AI answers?",
        answer:
          "They are the brands the assistants actually name, which may include local players and marketplaces you never listed. Track discovered brands, not only the rivals you already know, and decide which ones to treat as competitors and which to exclude.",
        body: [
          "MentionIndex discovers the brands named in each answer automatically, including ones you did not add, so a new local competitor shows up in the data.",
        ],
      },
      {
        heading: "How do you measure progress in India?",
        answer:
          "Run a fixed set of Indian questions on ChatGPT, Gemini, Claude and Perplexity at a regular interval. Record whether you are named, your position, how you are described and which sources are cited. Compare against the competitors that appear for India and review monthly.",
        body: [
          "Read the scores per engine and per topic, open the stored answers behind any number, and act on the questions where a competitor is named and you are not. Because answers vary between runs, judge visibility as a rate over a fixed prompt set, not a single screenshot.",
          "MentionIndex works for Indian brands, with GST shown on invoices, and runs against the assistants' official APIs. Use a trial with your own questions to see where you stand.",
        ],
      },
    ],
    faq: [
      {
        q: "Do AI assistants answer differently for Indian users?",
        a: "Often, yes. The sources they use and the wording of questions differ by market, so test the questions Indian customers actually ask.",
      },
      {
        q: "Should I test in Hindi or other languages?",
        a: "If your buyers search in Hindi, Hinglish or another language, add a few prompts in it and read them as a separate set. Answers can differ by language, so compare the ones you actually get.",
      },
      {
        q: "Do I need a separate tool for India?",
        a: "Not necessarily. What matters is that prompts can be framed for the Indian market, that your domains and aliases are recognised, and that pricing and data terms suit an Indian business, including GST on invoices and a DPDP Act notice.",
      },
      {
        q: "How soon can an Indian brand see improvement?",
        a: "Technical fixes can help within weeks. Earning mentions on cited sources usually takes longer.",
      },
    ],
    related: [
      { href: "/compare/best-ai-visibility-tools-india", label: "Compare AI visibility tools in India" },
      { href: "/blog/choose-prompts-to-track-ai-visibility", label: "How to choose prompts to track" },
      { href: "/compare/mentionindex-pricing-india", label: "MentionIndex pricing in India" },
    ],
  },
  {
    slug: "how-ai-assistants-use-search-and-citations",
    title: "How AI assistants use web search and citations",
    description:
      "ChatGPT, Perplexity, Gemini, Claude and Grok can search the web and cite sources. Here is what that means for your brand, and what nobody can promise.",
    inShort:
      "Major AI assistants can retrieve web pages at answer time and cite them. Whether search runs, and which sources are used, depends on the product, the question and the setting, so measure your own citations rather than assume.",
    category: "Fundamentals",
    published: "2026-09-26",
    updated: "2026-09-26",
    readingMinutes: 6,
    keywords: [
      "how AI assistants cite sources",
      "ChatGPT web search citations",
      "Perplexity citations",
      "Gemini grounding",
      "AI search sources",
    ],
    takeaways: [
      "Several assistants can search the web and show the sources they used.",
      "Search does not run on every answer, so the same question can be answered with or without sources.",
      "The chat app and the developer API do not always behave the same way.",
      "Citations are evidence you can measure. How each engine picks its sources is not fully public.",
    ],
    sections: [
      {
        heading: "Do AI assistants search the web?",
        answer:
          "Many now can. OpenAI, Google, Anthropic, xAI and Perplexity each offer a web search or grounding capability that lets a model retrieve pages while answering and attach the sources it used. It is a feature that can be on or off, not something every answer includes.",
        body: [
          "Without search, an assistant answers from what the model learned in training, which has a cutoff date and no source list. With search, the answer can reflect current pages and can include citations.",
        ],
      },
      {
        heading: "How do the five main assistants differ?",
        answer:
          "They offer similar ideas under different names and details. Rather than rank them, note that each returns citations in its own format and each decides for itself when to search. Treat any claim about exactly how a given engine chooses sources with caution.",
        list: [
          { title: "ChatGPT", body: "Offers a web search tool that can add cited sources to an answer." },
          { title: "Perplexity", body: "Built around retrieval, and returns cited sources with its answers." },
          { title: "Gemini", body: "Can ground answers in Google Search and return the sources it used." },
          { title: "Claude", body: "Offers a web search tool that can retrieve pages and cite them." },
          { title: "Grok", body: "Offers server-side web search that can include sources." },
        ],
      },
      {
        heading: "Why do answers with and without search differ?",
        answer:
          "Because search changes the input. An answer built from retrieved pages reflects what those pages say, while one built only from training reflects older, general knowledge. The chat app and the API can also make different choices, so a result you see in one may not match the other.",
        body: [
          "That is why MentionIndex runs checks on the official provider APIs with web search turned on and records which sources came back, so the sources behind each answer are stored with it.",
          "We do not claim that this is identical to what any one person sees in a chat app. It is a consistent, repeatable measurement, which is what makes a trend meaningful.",
        ],
      },
      {
        heading: "What should you do about it?",
        answer:
          "Find out which domains are cited for the questions that matter in your category, then work on being present and accurate on those sources. Do not assume any single tactic guarantees a citation, because the selection logic is not published.",
        body: [
          "Track citation share over time, and open the stored answers when a number changes. That is the reliable way to learn what actually moves your visibility.",
        ],
      },
    ],
    faq: [
      {
        q: "Does every AI answer include sources?",
        a: "No. Sources appear only when the assistant uses search for that answer, and the assistant decides that for itself.",
      },
      {
        q: "Are the cited sources the ones that influenced the answer?",
        a: "They are the sources the assistant reports using. How much each one shaped the wording is not something the assistants fully disclose, so treat citations as strong evidence rather than proof.",
      },
      {
        q: "Can I control which sources an assistant cites?",
        a: "Not directly. You can make accurate, easy-to-quote pages available and earn presence on sites that are cited often, then track whether citations change.",
      },
      {
        q: "Is the API the same as the chat app?",
        a: "Not always. Products can differ in defaults, tools and instructions. Use the same method for every check so your results are comparable.",
      },
    ],
    related: [
      { href: "/blog/how-to-get-cited-by-ai-assistants", label: "How to get cited by AI assistants" },
      { href: "/product/citation-tracking", label: "AI citation tracking" },
      { href: "/platforms/perplexity", label: "Track your brand in Perplexity" },
    ],
  },
  {
    slug: "how-to-run-an-ai-visibility-audit",
    title: "How to run an AI visibility audit in one afternoon",
    description:
      "A step-by-step AI visibility audit: pick your questions, test the assistants, check crawler access, quotable pages, brand consistency and cited sources.",
    inShort:
      "An AI visibility audit is a one-time review of whether AI assistants can reach and quote your site, whether they name your brand for your key questions, and which sources and competitors they cite instead.",
    category: "Playbook",
    published: "2026-10-04",
    updated: "2026-10-12",
    readingMinutes: 9,
    keywords: [
      "AI visibility audit",
      "AI SEO audit",
      "AI search audit",
      "AI brand audit",
      "GEO audit",
      "AEO checklist",
      "robots.txt AI crawlers",
    ],
    takeaways: [
      "An audit covers technical access, quotable pages, brand consistency, brand mentions and cited sources.",
      "Use twenty real customer questions, not brand-name queries, or you will measure the wrong thing.",
      "If AI crawlers are blocked, fix that first: nothing else matters for that engine.",
      "Record every answer in full so you can compare after you make changes.",
      "End the audit with a ranked list of five fixes, then track whether they worked.",
    ],
    sections: [
      {
        heading: "What is an AI visibility audit?",
        answer:
          "It is a structured review of how AI assistants treat your brand today. You check that they can reach your site, test whether they name you for the questions customers ask, and note which sources and competitors appear instead. The output is a ranked list of fixes.",
        body: [
          "Set aside an afternoon and one person. You need a spreadsheet, access to the main assistants and your site's robots.txt and sitemap.",
        ],
      },
      {
        heading: "Step 1: Which questions should you test?",
        answer:
          "Write twenty questions a real customer would type: category questions, comparison questions and problem questions. Avoid questions that already contain your brand name, because they test recall, not discovery. Keep the wording fixed so you can repeat the audit.",
        list: [
          { title: "Category", body: "What is the best tool for X, who offers X in my city." },
          { title: "Comparison", body: "X vs Y, alternatives to Y, is X worth it." },
          { title: "Problem", body: "How do I fix X, how do I measure X." },
        ],
      },
      {
        heading: "Step 2: How do you test the assistants?",
        answer:
          "Run every question in ChatGPT, Gemini, Claude and Perplexity, and in Grok if your audience uses it. Record whether you appear, your position in any list, the wording used about you and the sources cited. Run each question twice, on different days, because answers vary.",
        body: [
          "Copy the full answer into your sheet. A yes or no hides the detail you will need later, such as the description and the cited sources.",
        ],
      },
      {
        heading: "Step 3: Can AI crawlers reach your site?",
        answer:
          "Open your robots.txt and check whether AI crawlers such as GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot and Google-Extended are blocked, by name or by a blanket rule. Also check that your key pages are not marked noindex, have a canonical address and are listed in your sitemap.",
        body: [
          "Fix blockers first. A blocked crawler makes every other effort pointless for that engine.",
          "The free AI visibility checker covers most of this in a few seconds: it reports on AI crawler access in robots.txt, your sitemap, llms.txt, page metadata and structured data, with a fix for each item. It checks technical readiness only, not whether assistants name you.",
        ],
        list: [
          { title: "robots.txt", body: "Confirm the AI crawlers you want are allowed and that private areas are disallowed." },
          { title: "noindex", body: "Make sure important pages do not carry a noindex tag by mistake." },
          { title: "Sitemap", body: "List your sitemap in robots.txt and keep it current, so new pages are found." },
        ],
      },
      {
        heading: "Step 4: Are your pages easy to quote?",
        answer:
          "Give each key page one clear H1, a title and meta description that say what the page is, and an opening paragraph that answers the page's question on its own. Add structured data such as Organization and FAQPage where it matches real content on the page.",
        body: [
          "Assistants tend to quote short, self-contained statements. A page that buries its answer under marketing copy is harder to use than one that leads with it.",
        ],
      },
      {
        heading: "Step 5: Is your brand described consistently?",
        answer:
          "Check that your name, what you do and the key facts about you read the same on your site, your profiles and third-party pages. Inconsistent descriptions make it harder for an assistant to treat you as one clear entity.",
        body: [
          "Look at your homepage, About page, social profiles and any directory or review listings. Fix contradictions in the name, category and basic facts first.",
        ],
      },
      {
        heading: "Step 6: Which sources do assistants cite instead of you?",
        answer:
          "List the domains cited across all answers and count how often each appears. The most repeated ones are where your category is being described. Those sites, whether reviews, directories, news or competitors, become your priority list for earning a mention.",
        body: [
          "Also note which competitors are named most often and how they are described. That is the standard you are being compared against.",
          "MentionIndex records the cited sources for every answer and ranks the domains, so you can see where to earn mentions without counting by hand.",
        ],
      },
      {
        heading: "Step 7: How do you turn the audit into a plan?",
        answer:
          "Rank findings by impact and effort and keep five. Typical top items: remove a crawler block, add a direct answer and FAQ to a key page, create one comparison page, earn one placement on a frequently cited source, and set up repeated tracking to measure change.",
        body: [
          "Re-run the same questions in four to six weeks. Because you kept the wording and stored the answers, you can see what moved.",
        ],
      },
    ],
    faq: [
      {
        q: "How long does an AI visibility audit take?",
        a: "A first pass takes an afternoon for twenty questions across four assistants. The technical checks take minutes with the free checker; running the questions and reviewing cited sources takes most of the time. A repeat run is faster.",
      },
      {
        q: "How many questions should I test?",
        a: "Twenty is a workable starting set. Fewer than ten gives a weak picture; more than fifty is better handled by a tracker.",
      },
      {
        q: "Does a high readiness score mean AI assistants will mention me?",
        a: "No. It means your site is technically set up to be reached and read. Whether assistants name you depends on many other things, which is what tracking is for.",
      },
      {
        q: "How often should I repeat the audit?",
        a: "After any major site change, and at least every quarter. Re-run your tracked prompts at the same time to see whether fixes changed your visibility.",
      },
    ],
    related: [
      { href: "/tools/ai-visibility-checker", label: "Free AI visibility checker" },
      { href: "/blog/how-to-get-cited-by-ai-assistants", label: "How to get cited by AI assistants" },
      { href: "/blog/measure-ai-share-of-voice", label: "How to measure share of voice in AI answers" },
    ],
  },
];

export function getPost(slug: string) {
  return BLOG_POSTS.find((post) => post.slug === slug);
}

/** Stable anchor id for a section heading, used by the table of contents. */
export function sectionId(heading: string) {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}
