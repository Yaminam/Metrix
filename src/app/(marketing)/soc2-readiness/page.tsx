import { LegalPage, docMetadata } from "@/features/marketing/components/legal/legal-page";
import { SOC2 } from "@/content/legal";

export const metadata = docMetadata(SOC2);

export default function Page() {
  return <LegalPage doc={SOC2} />;
}
