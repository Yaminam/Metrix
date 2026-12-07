import { LegalPage, docMetadata } from "@/components/legal/legal-page";
import { DPDP } from "@/lib/legal-content";

export const metadata = docMetadata(DPDP);

export default function Page() {
  return <LegalPage doc={DPDP} />;
}
