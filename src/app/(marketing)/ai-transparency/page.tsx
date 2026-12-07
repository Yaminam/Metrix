import { LegalPage, docMetadata } from "@/features/marketing/components/legal/legal-page";
import { AI_TRANSPARENCY } from "@/content/legal";

export const metadata = docMetadata(AI_TRANSPARENCY);

export default function Page() {
  return <LegalPage doc={AI_TRANSPARENCY} />;
}
