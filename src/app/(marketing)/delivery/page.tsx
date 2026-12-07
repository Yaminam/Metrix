import { LegalPage, docMetadata } from "@/features/marketing/components/legal/legal-page";
import { DELIVERY } from "@/content/legal";

export const metadata = docMetadata(DELIVERY);

export default function Page() {
  return <LegalPage doc={DELIVERY} />;
}
