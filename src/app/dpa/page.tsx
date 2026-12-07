import { LegalPage, docMetadata } from "@/components/legal/legal-page";
import { DPA } from "@/lib/legal-content";

export const metadata = docMetadata(DPA);

export default function Page() {
  return <LegalPage doc={DPA} />;
}
