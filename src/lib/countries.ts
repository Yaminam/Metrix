export const COUNTRY_OPTIONS = [
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "CA", label: "Canada" },
  { code: "AU", label: "Australia" },
  { code: "IN", label: "India" },
  { code: "DE", label: "Germany" },
  { code: "FR", label: "France" },
  { code: "ES", label: "Spain" },
  { code: "IT", label: "Italy" },
  { code: "NL", label: "Netherlands" },
  { code: "BR", label: "Brazil" },
  { code: "MX", label: "Mexico" },
  { code: "SG", label: "Singapore" },
  { code: "AE", label: "United Arab Emirates" },
  { code: "ZA", label: "South Africa" },
  { code: "JP", label: "Japan" },
];

const NEEDS_ARTICLE = new Set(["US", "GB", "NL", "AE"]);

export function countryLabel(code: string): string {
  return COUNTRY_OPTIONS.find((c) => c.code === code)?.label ?? code;
}

// A natural mid-sentence phrase for a country code, e.g. "the United States",
// "India" - used to localize AI-drafted prompts so they read the way someone
// actually asking from that market would phrase it, e.g. "best {category} in
// India" instead of a country-blind, effectively-global-default question.
export function marketPhrase(code: string): string {
  const label = countryLabel(code);
  return NEEDS_ARTICLE.has(code) ? `the ${label}` : label;
}

// One representative IANA zone per supported country, used to auto-fill a
// sensible default the moment a brand's country is known/guessed. Multi-zone
// countries (US, CA, AU) default to their most common business zone - the
// timezone picker lets someone correct this to where the brand is actually
// based.
export const COUNTRY_TIMEZONE_DEFAULT: Record<string, string> = {
  US: "America/New_York",
  GB: "Europe/London",
  CA: "America/Toronto",
  AU: "Australia/Sydney",
  IN: "Asia/Kolkata",
  DE: "Europe/Berlin",
  FR: "Europe/Paris",
  ES: "Europe/Madrid",
  IT: "Europe/Rome",
  NL: "Europe/Amsterdam",
  BR: "America/Sao_Paulo",
  MX: "America/Mexico_City",
  SG: "Asia/Singapore",
  AE: "Asia/Dubai",
  ZA: "Africa/Johannesburg",
  JP: "Asia/Tokyo",
};

export const TIMEZONE_OPTIONS = [
  { id: "America/New_York", label: "Eastern Time (US)" },
  { id: "America/Chicago", label: "Central Time (US)" },
  { id: "America/Denver", label: "Mountain Time (US)" },
  { id: "America/Los_Angeles", label: "Pacific Time (US)" },
  { id: "America/Toronto", label: "Eastern Time (Canada)" },
  { id: "America/Vancouver", label: "Pacific Time (Canada)" },
  { id: "America/Sao_Paulo", label: "Brasília Time" },
  { id: "America/Mexico_City", label: "Mexico City Time" },
  { id: "Europe/London", label: "London" },
  { id: "Europe/Berlin", label: "Berlin" },
  { id: "Europe/Paris", label: "Paris" },
  { id: "Europe/Madrid", label: "Madrid" },
  { id: "Europe/Rome", label: "Rome" },
  { id: "Europe/Amsterdam", label: "Amsterdam" },
  { id: "Asia/Kolkata", label: "India Standard Time" },
  { id: "Asia/Dubai", label: "Gulf Standard Time" },
  { id: "Asia/Singapore", label: "Singapore" },
  { id: "Asia/Tokyo", label: "Japan Standard Time" },
  { id: "Australia/Sydney", label: "Sydney" },
  { id: "Australia/Perth", label: "Perth" },
  { id: "Africa/Johannesburg", label: "South Africa Standard Time" },
];

export function defaultTimezoneForCountry(code: string): string {
  return COUNTRY_TIMEZONE_DEFAULT[code] ?? "UTC";
}

export function timezoneLabel(id: string): string {
  return TIMEZONE_OPTIONS.find((t) => t.id === id)?.label ?? id;
}
