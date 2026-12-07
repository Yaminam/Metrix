import { LegalPage, docMetadata } from "@/components/legal/legal-page";
import { REFUNDS } from "@/lib/legal-content";

export const metadata = docMetadata(REFUNDS);

export default function Page() {
  return <LegalPage doc={REFUNDS} />;
}
