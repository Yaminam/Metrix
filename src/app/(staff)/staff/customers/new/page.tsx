import { ADMIN_BASE } from "@/server/staff/admin-path";
import { Breadcrumbs } from "@/features/staff/components/table-bits";
import { PageHeader } from "@/features/staff/components/ui";
import { CustomerForm } from "./customer-form";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "New customer - Staff",
  robots: { index: false, follow: false },
};

export default async function NewCustomerPage() {
  await requireStaffPage();
  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs trail={[{ label: "Billing", href: `${ADMIN_BASE}/billing` }, { label: "New customer" }]} />
        <PageHeader title="New customer" description="Create a user and workspace by hand, pick their plan and billing, and record what they've paid." />
      </div>
      <CustomerForm adminBase={ADMIN_BASE} />
    </div>
  );
}
