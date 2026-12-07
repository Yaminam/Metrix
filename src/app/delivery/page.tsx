import { LegalPage, docMetadata } from "@/components/legal/legal-page";
import { DELIVERY } from "@/lib/legal-content";

export const metadata = docMetadata(DELIVERY);

export default function Page() {
  return <LegalPage doc={DELIVERY} />;
}
