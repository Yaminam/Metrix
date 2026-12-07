// SAMPLE industry list for the Brand Index picker preview: Sector › Industry › Niche, with the other names
// buyers use for each niche. The real list will live in a staff-managed table; this is a starting shape.

export type Niche = { id: string; sector: string; industry: string; name: string; synonyms: string[] };

const N = (sector: string, industry: string, name: string, synonyms: string[]): Niche => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
  sector,
  industry,
  name,
  synonyms,
});

export const SAMPLE_INDUSTRIES: Niche[] = [
  N("Software", "Work management", "Project management software", ["project management", "task management", "work management", "kanban", "projects", "tasks"]),
  N("Software", "Work management", "Workplace collaboration software", ["collaboration", "team workspace", "team communication", "workplace", "approvals", "workloads"]),
  N("Software", "Work management", "HR and attendance software", ["hr software", "hrms", "attendance", "payroll", "leave management", "recognition"]),
  N("Software", "Sales & marketing software", "CRM software", ["crm", "customer relationship", "sales pipeline", "lead management"]),
  N("Software", "Sales & marketing software", "Email marketing software", ["email marketing", "newsletter", "email campaigns"]),
  N("Software", "Sales & marketing software", "SEO and AI visibility tools", ["seo", "ai visibility", "search optimisation", "rank tracking"]),
  N("Software", "Finance software", "Accounting software", ["accounting", "bookkeeping", "invoicing", "gst"]),
  N("Technology", "Social & messaging", "Social media platforms", ["social media", "social network", "photo sharing", "community"]),
  N("Technology", "Social & messaging", "Messaging apps", ["messaging", "chat app", "instant messaging"]),
  N("Fashion & Accessories", "Bags & Luggage", "Women's handbags", ["handbag", "handbags", "ladies bags", "purse", "tote", "sling bag"]),
  N("Fashion & Accessories", "Bags & Luggage", "Travel luggage", ["luggage", "suitcase", "trolley bag", "travel bag"]),
  N("Fashion & Accessories", "Bags & Luggage", "Backpacks", ["backpack", "rucksack", "school bag", "laptop backpack"]),
  N("Fashion & Accessories", "Footwear", "Running shoes", ["running shoes", "sports shoes", "sneakers", "trainers"]),
  N("Fashion & Accessories", "Apparel", "Women's clothing", ["women's clothing", "ethnic wear", "kurta", "dresses", "fashion"]),
  N("Beauty & Personal care", "Skincare", "Skincare", ["skincare", "face wash", "serum", "moisturiser", "sunscreen"]),
  N("Beauty & Personal care", "Haircare", "Haircare", ["haircare", "shampoo", "hair oil", "conditioner"]),
  N("Food & Beverage", "Packaged food", "Healthy snacks", ["snacks", "healthy snacks", "protein bars", "makhana"]),
  N("Food & Beverage", "Beverages", "Coffee brands", ["coffee", "cold brew", "instant coffee"]),
  N("Finance", "Banking & payments", "Payment gateways", ["payment gateway", "payments", "upi", "checkout"]),
  N("Finance", "Investing", "Investment apps", ["investing", "stock trading", "mutual funds", "demat"]),
  N("Services", "Marketing services", "Digital marketing agencies", ["marketing agency", "digital marketing", "performance marketing", "social media agency"]),
  N("Services", "Professional services", "Recruitment agencies", ["recruitment", "staffing", "hiring agency", "headhunting"]),
  N("Education", "Online learning", "Online courses", ["online courses", "edtech", "e-learning", "upskilling"]),
  N("Travel", "Stays", "Hotels and stays", ["hotel", "homestay", "resort", "stays"]),
];

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter((w) => w.length > 2);

/**
 * Plain text match, no AI: score each niche by how many of its name and synonym words appear in the brand's
 * category and description. The real flow sends this shortlist to the profile AI call to pick from.
 */
export function shortlistNiches(text: string, limit = 4): Niche[] {
  const hay = ` ${text.toLowerCase()} `;
  const tokens = new Set(words(text));
  return SAMPLE_INDUSTRIES.map((n) => {
    let score = 0;
    for (const phrase of [n.name, ...n.synonyms]) {
      const p = phrase.toLowerCase();
      if (hay.includes(p)) score += 3 + p.split(" ").length;
      else score += words(p).filter((w) => tokens.has(w)).length;
    }
    return { n, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.n);
}

export function searchNiches(query: string, limit = 6): { niche: Niche; matched: string | null }[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const out: { niche: Niche; matched: string | null }[] = [];
  for (const n of SAMPLE_INDUSTRIES) {
    if (n.name.toLowerCase().includes(q) || n.industry.toLowerCase().includes(q)) out.push({ niche: n, matched: null });
    else {
      const hit = n.synonyms.find((s) => s.includes(q) || q.includes(s));
      if (hit) out.push({ niche: n, matched: hit });
    }
  }
  return out.slice(0, limit);
}
