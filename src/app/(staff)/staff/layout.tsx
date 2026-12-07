import { ADMIN_BASE, ADMIN_LOGIN_PATH } from "@/server/staff/admin-path";
import { NoAnalytics } from "@/components/analytics/no-analytics";
import { redirect } from "next/navigation";
import { getStaffUser } from "@/server/staff/staff";
import { StaffShell } from "@/features/staff/components/staff-shell";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  // The control panel has its own sign-in, unrelated to the main app's login:
  // no control-panel session means the panel's sign-in page, whoever is (or
  // isn't) signed in on the main site.
  const staffUser = await getStaffUser();
  if (!staffUser) redirect(ADMIN_LOGIN_PATH);

  return <StaffShell staffEmail={staffUser.email ?? ""} role={staffUser.staffRole.replace("_", " ")} adminBase={ADMIN_BASE}>
      <NoAnalytics />
      {children}
    </StaffShell>;
}
