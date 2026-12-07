import { marketPhrase } from "@/config/countries";
import type { CheckLocale } from "./types";

// Every connector sends this as a system instruction (or the closest
// per-provider equivalent) alongside the prompt itself. Without it, none of
// the 5 engines had any notion of where the brand actually operates, so a
// brand based in e.g. India got answers shaped by whatever market the model
// defaults to (usually US/global) - the fix is making every check explicitly
// aware of the brand's real country before it answers.
export function buildLocaleInstruction(locale: CheckLocale): string {
  const market = marketPhrase(locale.country);
  return (
    `The person asking this question is based in ${market} (local timezone: ${locale.timezone}). ` +
    `Answer exactly as you would for someone actually searching from there: prioritize the products, ` +
    `providers, pricing, availability, and terminology relevant to that specific market rather than a ` +
    `generic worldwide or US-centric default. If your answer would reasonably differ by country, answer ` +
    `for ${market} specifically. Keep your reply in the same language you would normally use unless the ` +
    `question itself is written in another language.`
  );
}
