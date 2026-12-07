import { LegalPage, docMetadata } from "@/components/legal/legal-page";
import { AI_TRANSPARENCY } from "@/lib/legal-content";

export const metadata = docMetadata(AI_TRANSPARENCY);

export default function Page() {
  return <LegalPage doc={AI_TRANSPARENCY} />;
}
