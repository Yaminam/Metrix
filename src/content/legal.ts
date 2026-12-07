import { LEGAL, SUBPROCESSORS, type LegalDoc } from "@/config/legal-entity";

const E = LEGAL.entity;
const P = LEGAL.product;
const contact = "the contact form on our website";

export const TERMS: LegalDoc = {
  slug: "terms",
  path: "/terms",
  title: "Terms of Service",
  short: "The agreement between you and us for using the product.",
  description: `The terms of service for ${P}: accounts, plans and billing, acceptable use, data ownership, liability and how disputes are resolved under Indian law.`,
  sections: [
    {
      h: "1. Who we are and what this covers",
      p: [
        `${P} is a software service operated by ${E} ("we", "us"). It lets you track how AI assistants such as ChatGPT, Gemini, Claude, Perplexity and Grok mention your brand. These terms are a binding agreement between you (or the organisation you represent) and us. By creating an account or using the service you accept them.`,
        "If you use the service for an organisation, you confirm you have authority to bind it. The service is meant for business use, and you must be at least 18 years old and capable of entering a contract under the Indian Contract Act, 1872.",
      ],
    },
    {
      h: "2. Your account",
      ul: [
        "Give accurate information and keep your login secure. You are responsible for activity under your account.",
        "Owners and admins of a workspace decide who else has access and at what role.",
        "Tell us promptly if you suspect unauthorised access.",
      ],
    },
    {
      h: "3. The service and how checks work",
      p: [
        "A check sends the prompt text you have chosen to an AI provider through that provider's official API and stores the answer, so we can measure mentions, position, sentiment, citations and competitors. AI answers vary between runs, models and locations, so results are a measurement of what those systems said at that time. They are not a guarantee of how any AI system will describe your brand in future.",
        "We may change, improve or remove features. Where a change materially reduces what a paid plan includes, we will give reasonable notice.",
      ],
    },
    {
      h: "4. Plans, limits and payment",
      ul: [
        "Each plan has limits on brands, prompts and engines. Limits are enforced by the service and shown on the billing page.",
        "Prices are shown in US dollars (USD) and exclude tax. Applicable taxes (such as GST or VAT) are calculated by our payment partner based on your location and shown before you pay.",
        "Online payments are processed by Dodo Payments, who act as the merchant of record for your purchase and issue your invoice. We do not see or store your card or bank details. Paid plans are subscriptions that renew automatically at the end of each billing period (monthly or annual) until you turn auto-renew off on the billing page; your plan stays active for the period you have paid for. An upgrade takes effect at once and you are charged the prorated difference for the rest of the current period; a downgrade takes effect from your next billing date.",
        "If a payment is overdue we allow a grace period of 7 days, after which the workspace moves to the free plan. Your data is not deleted because of a lapse, but limits of the free plan apply and content above them may become read-only.",
        "Refunds and cancellation are covered by our Cancellation and Refund Policy. In short: fees for a period already started are non-refundable, except in the cases listed in that policy or where the law requires otherwise.",
      ],
    },
    {
      h: "5. Free trial",
      p: ["The free trial gives limited access (one brand, five prompts, ChatGPT only, seven days, no card required). We may change or end trials for a workspace that abuses them."],
    },
    {
      h: "6. Your data and content",
      p: [
        "You keep ownership of your brand information, prompts and the data you put in. You give us a limited licence to host, process and display it, and to send prompts to the AI providers you have selected, only to provide the service to you.",
        "You must have the right to use anything you submit, and you must not submit personal data of individuals as prompt text unless you have a lawful basis to do so.",
        "We do not use your data to train AI models. See our Privacy policy and AI transparency page for details.",
      ],
    },
    {
      h: "7. Acceptable use",
      p: ["You agree not to:"],
      ul: [
        "break the law or infringe anyone's rights;",
        "probe, scan or test the vulnerability of the service, or bypass its limits, rate limits or access controls;",
        "resell or offer the service to third parties as a competing product, except as an agency running checks for your own clients under a plan that allows it;",
        "use automated means to place load on the service beyond normal use, or to scrape it;",
        "submit malicious code, or content that is unlawful, defamatory or harmful.",
      ],
    },
    {
      h: "8. Suspension and termination",
      p: [
        "You can stop using the service and delete your account at any time from Workspace settings. We may suspend or end access if you breach these terms, if payment is not made, or if required by law, and we will tell you why when we reasonably can.",
        "When an account ends, your right to use the service ends. Sections that by nature should survive (ownership, liability, governing law) continue.",
      ],
    },
    {
      h: "9. Third-party AI providers",
      p: ["The service depends on third-party AI providers (see the sub-processor list in our DPA). We do not control them, and their availability, pricing and outputs can change. Their own terms apply to the requests we send on your behalf. If a provider is unavailable, checks may fail or be delayed, and no usage is charged to you for checks that did not run."],
    },
    {
      h: "10. Disclaimers",
      p: [
        `The service is provided "as is" and "as available". To the extent permitted by law we do not promise that it will be uninterrupted or error-free, or that AI outputs are accurate, complete or suitable for a particular decision. You are responsible for how you use the insights.`,
      ],
    },
    {
      h: "11. Limitation of liability",
      p: [
        "To the extent permitted by law, we are not liable for indirect, incidental or consequential loss, or for loss of profit, revenue or goodwill. Our total liability arising out of the service in any 12-month period is limited to the fees you paid us for that period (or INR 10,000 equivalent if you are on a free plan). Nothing in these terms limits liability that cannot be limited by law.",
      ],
    },
    {
      h: "12. Indemnity",
      p: ["You will indemnify us against third-party claims arising from your breach of these terms or from content you submit in breach of them."],
    },
    {
      h: "13. Changes to these terms",
      p: ["We may update these terms. For material changes we will notify you in the app or by email before they apply. Continuing to use the service after that means you accept the updated terms."],
    },
    {
      h: "14. Governing law and disputes",
      p: [
        `These terms are governed by the laws of India. The courts in ${LEGAL.jurisdiction} have exclusive jurisdiction, subject to any mandatory rights you have. We would like to resolve disagreements amicably first, so please write to us before starting formal proceedings.`,
      ],
    },
    {
      h: "15. Contact",
      p: [`Questions about these terms: use ${contact}, or email ${LEGAL.supportEmail}.`],
    },
  ],
  note: "This document is a good-faith draft prepared for launch. Have it reviewed by your legal counsel before relying on it.",
};

export const DPA: LegalDoc = {
  slug: "dpa",
  path: "/dpa",
  title: "Data Processing Addendum",
  short: "How we process personal data on your behalf.",
  description: `The data processing agreement between ${P} and its customers: roles, sub-processors, security measures, breach notice and deletion of customer data.`,
  sections: [
    {
      h: "1. Scope and roles",
      p: [
        `This addendum forms part of the Terms of Service between you (the customer) and ${E}. For personal data you put into ${P} or that appears in the AI answers we store for you, you are the controller (a "Data Fiduciary" under India's Digital Personal Data Protection Act, 2023) and we are your processor (a "Data Processor"). For our own account, billing and security data, we are the controller.`,
        "It applies alongside applicable laws including the DPDP Act, 2023 and the Information Technology Act, 2000.",
      ],
    },
    {
      h: "2. What we process",
      ul: [
        "Account data: name, email address and role of your team members.",
        "Workspace data: brand names, domains, competitors, prompts you track and settings.",
        "Check data: the AI answers, citations and derived metrics (mentions, sentiment, position). These are generally about organisations, not people, but may incidentally contain names of individuals.",
        "Files you upload, only if you choose to: a Search Console queries export (top queries with clicks and impressions) and aggregated AI crawler counts from a server log (per day, crawler, page path and response class, with no IP addresses or query strings), each kept for a rolling 90 days and deletable by you at any time.",
        "Usage and security data: logs, timestamps, IP addresses of sign-ins and admin actions.",
      ],
    },
    {
      h: "3. Our commitments",
      ul: [
        "We process personal data only on your documented instructions, which are these terms and your use of the product, unless the law requires otherwise.",
        "Everyone with access is bound by confidentiality.",
        "We apply security measures described on our Security page, including tenant isolation by database row-level security, encryption in transit, secrets kept server-side and audit logging of staff actions.",
        "We help you respond to requests from individuals. You can export a workspace's data and delete brands or your account yourself, and we assist for anything else.",
        "We notify you without undue delay after becoming aware of a personal data breach affecting your data, with the information we have to help you meet your own obligations, including to the Data Protection Board of India where applicable.",
        "On termination we delete or return your data as described below, unless the law requires us to keep it.",
      ],
    },
    {
      h: "4. Sub-processors",
      p: ["You authorise the sub-processors below. We give notice of new ones by updating this page and, for material additions, by email to your account owner, so you can object."],
    },
    {
      h: "5. International transfers",
      p: [
        "Our primary database is in Singapore. Some sub-processors process data in other countries. Transfers out of India are made in line with the DPDP Act, 2023 and any restrictions notified by the Government of India.",
      ],
    },
    {
      h: "6. Retention and deletion",
      p: [
        "We keep workspace data while your account is active. Deleting a brand permanently removes its competitors, prompts and check history. Deleting your account removes your login and every workspace you alone belong to. Backups roll off on the provider's standard schedule. On request we will confirm deletion in writing.",
      ],
    },
    {
      h: "7. Audits",
      p: ["On reasonable written notice, not more than once a year, we will answer security questionnaires and provide information needed to show compliance with this addendum. Independent audits are not currently offered. See our SOC 2 readiness page for our current position."],
    },
    {
      h: "8. Order of precedence",
      p: ["If this addendum conflicts with the Terms of Service on the processing of personal data, this addendum prevails."],
    },
  ],
  note: "This addendum is a good-faith draft. If you need a signed copy, or your own template, contact us. Have it reviewed by counsel before relying on it.",
};

export const DPDP: LegalDoc = {
  slug: "dpdp",
  path: "/dpdp",
  title: "DPDP Act compliance",
  short: "How we comply with India's Digital Personal Data Protection Act.",
  description: `How ${P} handles personal data under India's DPDP Act, 2023: consent, purposes, your rights as a data principal and our Grievance Officer.`,
  sections: [
    {
      h: "India: the DPDP Act, 2023",
      p: [
        `${P} is operated from India and is currently offered to customers in India. Our primary law is the Digital Personal Data Protection Act, 2023 (DPDP Act), with the Information Technology Act, 2000. Under the DPDP Act we act as a Data Fiduciary for our own account, billing and security data, and as a Data Processor for the workspace content you put in.`,
      ],
      ul: [
        "We process personal data with your consent or for purposes the Act permits, such as providing the account you asked for and meeting legal obligations, and we say what we use it for.",
        "You can access your data, correct it, have it erased, nominate someone to act for you, and have grievances redressed.",
        "We keep data only as long as needed for the purpose or as the law requires, and we protect it with reasonable security safeguards.",
        "If a breach affects personal data we tell affected people and the Data Protection Board of India as the Act requires.",
        "Grievances go to our Grievance Officer through the contact form, are acknowledged within 48 hours and resolved within 30 days. You may complain to the Data Protection Board of India if you are not satisfied.",
      ],
    },
    {
      h: "Roles",
      p: ["For your workspace content we are your Data Processor and you are the Data Fiduciary (see our DPA). For account, billing, security and website analytics data we are the Data Fiduciary."],
    },
    {
      h: "Purposes and consent",
      ul: [
        "Providing the service you asked for: account and workspace data.",
        "Security, fraud and abuse prevention, and improving the product.",
        "Legal obligations, such as tax and accounting records under Indian GST and income-tax law.",
        "Consent: analytics cookies (Google Analytics, Microsoft Clarity). Nothing loads until you accept, and you can change your choice from Cookie settings in the footer.",
      ],
    },
    {
      h: "Your rights as a Data Principal",
      ul: [
        "access a summary of your personal data and how it is processed;",
        "correct inaccurate or incomplete data, and update it;",
        "erase your data when it is no longer needed for its purpose;",
        "nominate another person to exercise your rights if you die or become incapacitated;",
        "have your grievance redressed, and withdraw consent at any time, without affecting earlier processing.",
      ],
    },
    {
      h: "How to exercise them",
      p: [
        `Workspace owners can export a workspace and delete brands or the whole account in Workspace settings. For anything else use ${contact}. We acknowledge requests within 48 hours and aim to resolve them within 30 days. If you are not satisfied you may complain to the Data Protection Board of India.`,
      ],
    },
    {
      h: "Security and breaches",
      p: ["Measures are on our Security page. If a breach affects personal data, we tell the affected people and the Data Protection Board of India as the Act requires."],
    },
    {
      h: "Availability",
      p: [`${P} is currently offered only to customers in India. Visitors from other regions can join the waitlist.`],
    },
  ],
  note: "Draft for launch. Have it reviewed by counsel before relying on it for DPDP Act compliance.",
};

export const AI_TRANSPARENCY: LegalDoc = {
  slug: "ai-transparency",
  path: "/ai-transparency",
  title: "AI transparency",
  short: "Where AI is used in the product, and what it does with your data.",
  description: `How ${P} uses AI models from OpenAI, Google, Anthropic, Perplexity and xAI, what data they see, and the known limits of AI-generated results.`,
  sections: [
    {
      h: "What the product does",
      p: [`${P} measures how AI assistants talk about your brand. To do that it uses AI models in two ways: to collect answers, and to analyse them.`],
    },
    {
      h: "1. Collecting answers",
      p: [
        "Each check sends the prompt you selected to the official API of an AI provider (OpenAI, Google, Anthropic, Perplexity and xAI) and records the answer, the model that gave it, the time and any sources it cited. We do not scrape consumer chat apps. Answers can differ from what a person sees in the chat app, because API responses vary by model, settings and location.",
      ],
    },
    {
      h: "2. Analysing answers",
      p: [
        "We then pass each stored answer, with your brand and competitor names, to an AI model (currently Anthropic Claude, with Google Gemini as a fallback) that extracts structured signals: whether you were mentioned, your position, the sentiment, which competitors appeared and whether your brand was confused with another entity. The full original answer is always kept so you can check any number against it.",
      ],
    },
    {
      h: "3. Suggestions and generated content",
      p: [
        "Some features, such as prompt suggestions, query fan-out and opportunities, use AI to draft recommendations from your data. These are suggestions for you to review, not decisions made about you, and nothing is published or sent anywhere automatically.",
      ],
    },
    {
      h: "What data the models see",
      ul: [
        "Prompt text you track, brand and competitor names and domains, and the answers being analysed.",
        "We do not send your login details, billing details or other customers' data.",
        "We do not use your data to train or fine-tune models. Providers process requests under their API terms; see the sub-processor list in our DPA.",
      ],
    },
    {
      h: "Limits you should know",
      ul: [
        "AI answers are probabilistic. Running the same prompt twice can give different results, so we show trends over many checks.",
        "Sentiment, position and entity detection are automated and can be wrong. Open the raw answer behind any figure to verify it.",
        "AI systems can state inaccurate things about your brand. We report what they said. We do not verify that it is true.",
      ],
    },
    {
      h: "Human oversight",
      p: ["Our team does not read your answers as part of normal operation. Staff access is limited by role, and every staff action on customer data is logged. Contact us if you believe something is wrong or want a result reviewed."],
    },
  ],
  note: "We update this page when we add or change how AI is used.",
};

export const SOC2: LegalDoc = {
  slug: "soc2-readiness",
  path: "/soc2-readiness",
  title: "SOC 2 readiness",
  short: "Where we stand against SOC 2, stated plainly.",
  description: `${P}'s current security controls and SOC 2 readiness status: what is already in place, what is in progress and what we do not yet claim.`,
  sections: [
    {
      h: "Our status",
      p: [
        `${P} is not SOC 2 certified and has not been audited by an independent CPA firm. We are building the controls a SOC 2 Type I audit looks for, so an audit can follow as the business grows. We will not describe ourselves as compliant or certified until an independent report exists, and we will link it here.`,
      ],
    },
    {
      h: "Controls in place today",
      ul: [
        "Tenant isolation: row-level security in the database, so one customer's data cannot be read by another even if the application had a bug.",
        "Role-based access inside workspaces (owner, admin, member) and separate role-based staff access (super admin, billing, content, support).",
        "Secrets and provider API keys are kept on the server only and never sent to the browser.",
        "Encryption in transit (HTTPS) and a managed database with encryption at rest.",
        "Rate limiting on sign-in and public forms, and plan limits enforced in the database.",
        "Audit log of staff actions on customer accounts, with time, actor and request details.",
        "Automated tests and CI checks on every change; database changes are made through versioned migrations.",
        "Self-service data export and account deletion.",
      ],
    },
    {
      h: "What we do not have yet",
      ul: [
        "An independent SOC 2 or ISO 27001 report.",
        "Formal, documented policies reviewed by an auditor (access review, incident response, change management, vendor management).",
        "Continuous compliance monitoring and a formal penetration test by a third party.",
      ],
    },
    {
      h: "Roadmap",
      ul: [
        "Write and approve the core policies.",
        "Collect evidence continuously with a compliance tool.",
        "Commission an independent penetration test.",
        "Start a SOC 2 Type I audit, then Type II.",
      ],
    },
    {
      h: "Security questionnaires",
      p: [`Need answers for a vendor review? Send us your questionnaire at ${LEGAL.securityEmail} or through ${contact}. We will answer it truthfully, including where the answer is "not yet".`],
    },
  ],
  note: "We update this page as our position changes. Report a vulnerability to ${LEGAL.securityEmail}.",
};


export const REFUNDS: LegalDoc = {
  slug: "refunds",
  path: "/refunds",
  title: "Cancellation and Refund Policy",
  short: "How to cancel, and when we refund a payment.",
  description: `How to cancel a ${P} plan, what happens to your access, and the cases in which a payment is refunded and how long a refund takes.`,
  sections: [
    {
      h: "1. Free trial",
      p: ["The free trial costs nothing and needs no card, so there is nothing to refund. It ends after seven days unless you choose a paid plan."],
    },
    {
      h: "2. Cancelling",
      ul: [
        "Paid plans do not renew automatically, so there is nothing to cancel and you will not be charged again unless you choose to pay for another period.",
        "If you no longer want the plan, simply do not renew. Your plan stays active until the end of the period you paid for, then moves to the free plan after the grace period in our Terms.",
        "You can ask us to delete your workspace and data at any time from your settings or by writing to us.",
      ],
    },
    {
      h: "3. When we refund",
      p: ["We refund the amount you paid, including GST, in these cases:"],
      ul: [
        "You were charged twice for the same period, or the amount charged was more than the price shown at checkout.",
        "Your payment was successful but your plan or credits were not activated, and we could not fix that within two working days of you telling us.",
        "The service was unavailable for a long stretch of the period you paid for and we agree that a refund is fair.",
        "A law that applies to you requires it.",
      ],
    },
    {
      h: "4. When we do not refund",
      ul: [
        "Change of mind after a billing period has started, or unused time left in a period.",
        "Credit add-ons once any of the credits have been used.",
        "Results that differ from what you hoped for. AI answers vary by engine, model and time, and we measure them rather than control them.",
      ],
    },
    {
      h: "5. How to ask, and how long it takes",
      ul: [
        `Write to ${LEGAL.billingEmail} from the email on your account with the payment reference shown on your receipt, within 30 days of the payment.`,
        "We reply within two working days. If a refund is approved, we start it within seven working days.",
        "Refunds go back to the original payment method through Dodo Payments. Your bank or card issuer usually takes another five to seven working days to show the credit.",
      ],
    },
    {
      h: "6. Chargebacks",
      p: ["If you have a problem with a payment, please write to us first so we can fix it quickly. A refund we have already made cannot also be disputed with your bank."],
    },
  ],
};

export const DELIVERY: LegalDoc = {
  slug: "delivery",
  path: "/delivery",
  title: "Delivery and Service Access",
  short: "How and when your plan is activated. There is no physical shipping.",
  description: `${P} is a digital service with no physical shipping. See how and when your plan and credits are activated after payment.`,
  sections: [
    {
      h: "1. Digital service, no shipping",
      p: [`${P} is an online software service. Nothing is shipped, and there are no delivery charges. You use it in your web browser.`],
    },
    {
      h: "2. When you get access",
      ul: [
        "The free trial starts as soon as you sign up and create your first brand.",
        "A paid plan or a credit add-on is activated automatically as soon as your payment is confirmed, usually within a few minutes.",
        "You receive a receipt by email, and the billing page shows your plan and the date it runs until.",
      ],
    },
    {
      h: "3. If your plan is not activated",
      p: [`If you have paid and your plan or credits have not appeared after 30 minutes, write to ${LEGAL.billingEmail} with the payment reference. We will activate it or refund you under our Cancellation and Refund Policy.`],
    },
    {
      h: "4. Availability",
      p: ["The service is currently offered to customers in India. We aim to keep it available at all times but cannot promise uninterrupted access. Planned maintenance is announced where practical."],
    },
  ],
};

export const LEGAL_DOCS: LegalDoc[] = [TERMS, REFUNDS, DELIVERY, DPA, DPDP, AI_TRANSPARENCY, SOC2];
export { SUBPROCESSORS };
