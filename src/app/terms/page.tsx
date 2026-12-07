import { LegalPage, docMetadata } from "@/components/legal/legal-page";
import { TERMS } from "@/lib/legal-content";

export const metadata = docMetadata(TERMS);

export default function Page() {
  return <LegalPage doc={TERMS} />;
}
