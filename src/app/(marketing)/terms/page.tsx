import { LegalPage, docMetadata } from "@/features/marketing/components/legal/legal-page";
import { TERMS } from "@/content/legal";

export const metadata = docMetadata(TERMS);

export default function Page() {
  return <LegalPage doc={TERMS} />;
}
