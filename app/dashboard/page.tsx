import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveSessionToken } from "@/lib/session";
import {
  getLicensesForClinic,
  hasCompletedCategoryOnboarding,
  getEnabledCategoryTypeKeys,
  getCategoriesForClinic,
  getLatestFeesForClinic,
} from "@/lib/models";
import { canDeleteRecords } from "@/lib/permissions";
import DashboardClient from "./DashboardClient";
import { getScanningConfig, isScanningAvailable } from "@/lib/scanning";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const session = resolveSessionToken(token);
  if (!session) {
    redirect("/login");
  }
  const { clinic, user: currentUser } = session;

  // Covers both brand-new signups (redirected here before finishing
  // onboarding, e.g. closed the tab) and pre-existing clinics that
  // signed up before category types existed — neither has a
  // user_category_types row yet, so send them to pick their types.
  if (!hasCompletedCategoryOnboarding(clinic.id)) {
    redirect("/onboarding");
  }

  const licenses = getLicensesForClinic(clinic.id);
  const enabledTypeKeys = getEnabledCategoryTypeKeys(clinic.id);
  const categories = getCategoriesForClinic(clinic.id);
  const canDelete = canDeleteRecords(currentUser?.role);
  const scanningConfig = getScanningConfig();
  // Never send the password hash to a client component.
  const { password: _password, ...clinicWithoutPassword } = clinic;

  return (
    <DashboardClient
      clinic={clinicWithoutPassword}
      initialLicenses={licenses}
      latestFees={getLatestFeesForClinic(clinic.id)}
      enabledTypeKeys={enabledTypeKeys}
      initialCategories={categories}
      canDelete={canDelete}
      scanning={{
        available: isScanningAvailable(clinic),
        providerLabel: scanningConfig.providerLabel,
        reason: scanningConfig.provider
          ? "An owner or admin can turn it on in Settings."
          : "It isn't set up on this server.",
      }}
    />
  );
}
