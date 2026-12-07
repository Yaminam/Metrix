import { LegalPage, docMetadata } from "@/components/legal/legal-page";
import { SOC2 } from "@/lib/legal-content";

export const metadata = docMetadata(SOC2);

export default function Page() {
  return <LegalPage doc={SOC2} />;
}
