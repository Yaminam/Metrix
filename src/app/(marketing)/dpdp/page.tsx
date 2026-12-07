import { LegalPage, docMetadata } from "@/features/marketing/components/legal/legal-page";
import { DPDP } from "@/content/legal";

export const metadata = docMetadata(DPDP);

export default function Page() {
  return <LegalPage doc={DPDP} />;
}
