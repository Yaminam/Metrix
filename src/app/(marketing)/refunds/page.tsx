import { LegalPage, docMetadata } from "@/features/marketing/components/legal/legal-page";
import { REFUNDS } from "@/content/legal";

export const metadata = docMetadata(REFUNDS);

export default function Page() {
  return <LegalPage doc={REFUNDS} />;
}
