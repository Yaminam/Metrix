// Copy for the home page, taken verbatim from the Framer landing (framer/canvas.json and the code
// components). Northwind Running and Ridgeline Packs are fictional brands and every number is
// illustrative, which the UI labels wherever the data appears.

export const HERO = {
  deck: "See which brands AI recommends to your buyers, then open the answers and sources behind each mention.",
  ctaLabel: "Start tracking",
};

export const NORTHWIND = {
  brand: "Northwind Running",
  question: "What are the best running shoes for marathon training?",
  answerLead: "Pacer Athletics offers a cushioned ride.",
  answerTail: "is a strong pick for long training days.",
  missedQuestion: "Which running shoes have good cushioning for long runs?",
  months: [
    { short: "Jan", full: "January", value: 52, x: 4, y: 41 },
    { short: "Feb", full: "February", value: 56, x: 102, y: 30 },
    { short: "Mar", full: "March", value: 59, x: 201, y: 21 },
    { short: "Apr", full: "April", value: 64, x: 296, y: 6 },
  ],
} as const;

export const STORY_CHAPTERS = [
  {
    step: "Question",
    title: "Start with a buyer’s question.",
    copy: "A runner asks for marathon shoe recommendations. Northwind tracks the question to see which brands make the shortlist.",
  },
  {
    step: "Answer",
    title: "See who gets recommended.",
    copy: "Pacer Athletics comes first. Northwind appears second. The saved answer shows exactly how each shoe was described.",
  },
  {
    step: "Sources",
    title: "Follow the citations.",
    copy: "Stride Review and Run Journal are the two pages a runner could follow from this answer.",
  },
  {
    step: "Visibility",
    title: "Measure the bigger picture.",
    copy: "This recommendation counts once. Across 100 tracked answers, Northwind appears in 64.",
  },
] as const;

export const MEASURES = {
  eyebrow: "What Metrix measures",
  title: "What one answer tells you.",
  body: "Follow Northwind’s marathon-training answer from the shortlist to the pages it cites, then see how it counts toward visibility.",
  items: [
    {
      key: "rank",
      title: "Ranked #2",
      body: "The answer recommends Pacer Athletics first and Northwind Running second.",
    },
    {
      key: "sources",
      title: "Two cited sources",
      body: "Stride Review and Run Journal are the two sources cited in this same answer.",
    },
    {
      key: "visibility",
      title: "64% visibility",
      body: "This answer is one of 64 that mention Northwind out of 100 tracked. One of the other 36 asked about cushioning for long runs.",
    },
  ],
} as const;

export const SETUP = {
  missedLabel: "One of the 36 missed answers",
  nextLabel: "Northwind’s next check",
  nextBody: "ChatGPT’s answer left Northwind out. The team will run the same question again and compare the two answers.",
  title: "Set up the next check.",
  steps: [
    { key: "brand", title: "Choose the brand", body: "Use Northwind Running’s website and confirm the brands it competes with." },
    {
      key: "question",
      title: "Keep the question",
      body: "Save the cushioning question exactly as the runner asked it. Keep ChatGPT as the engine.",
    },
    {
      key: "run",
      title: "Run and compare",
      body: "Run the check again. Did Northwind appear this time? Compare its position and the cited pages with the saved answer.",
    },
  ],
  primary: "Start tracking my brand",
  secondary: "Tracking for clients?",
  enginesLabel: "AI engines tracked",
} as const;

export const AGENCIES = {
  kicker: "For agencies",
  title: "Now add a second client.",
  body: "Northwind is your agency’s first client. Ridgeline makes backpacks, so its buyers ask about airline fit. Give each brand its own workspace and competitors.",
  cta: "Talk to us about agency plans",
  cardTitle: "Client questions · ChatGPT",
  clients: [
    { name: "Northwind Running", question: "Cushioning for long runs", quoted: false },
    { name: "Ridgeline Packs", question: "Which carry-on backpacks fit under an airplane seat?", quoted: true },
  ],
  note: "Compare each client with its own previous run.",
  link: "See trial and reporting details",
} as const;

export const AGENCY_FAQ = {
  kicker: "Agency FAQ",
  title: "Before you bring clients on board.",
  link: "Try Northwind’s first check",
  items: [
    {
      q: "Can we try this with both clients?",
      a: "The seven-day trial covers one brand. Start with Northwind and run up to five ChatGPT prompts with 20 credits. You can discuss an agency plan when you’re ready to add Ridgeline.",
    },
    {
      q: "How do we keep client results separate?",
      a: "Each client gets a workspace with its own brand, competitors, questions, and results. Northwind’s running shoe checks stay separate from Ridgeline’s backpack checks.",
    },
    {
      q: "What does Northwind’s 64% visibility mean?",
      a: "Northwind appeared in 64 of 100 tracked answers in the example period. Position and sentiment are measured separately.",
    },
    {
      q: "Why might Ridgeline see a different answer in ChatGPT?",
      a: "Metrix runs the saved question through the provider’s API. Chat history, settings, and timing can influence what Ridgeline sees in a personal chat.",
    },
    {
      q: "What can we share with a client?",
      a: "Paid plans support report links, print-ready reports, and CSV exports. Share Northwind’s shoe findings from its workspace and Ridgeline’s backpack findings from its own.",
    },
  ],
} as const;

export const TRIAL = {
  title: "Run your first check.",
  lead: "Start the one-brand trial with Northwind. Ask ChatGPT the question its team chose earlier.",
  after: "That first answer is Northwind’s baseline. Compare the next run to see whether its mention, position, or cited sources change.",
  primary: "Start my one-brand trial",
  primaryNote: "7 days · 20 credits · No card required",
  secondary: "Talk to us about adding Ridgeline",
  secondaryNote: "Explore a workspace for your second client.",
} as const;
