import { LegalPage, docMetadata } from "@/features/marketing/components/legal/legal-page";
import { DPA } from "@/content/legal";

export const metadata = docMetadata(DPA);

export default function Page() {
  return <LegalPage doc={DPA} />;
}
