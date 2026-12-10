import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";
import {
  getClinicById,
  getLicensesForClinic,
  hasCompletedCategoryOnboarding,
  getEnabledCategoryTypeKeys,
  getCategoriesForClinic,
  getUserById,
  getLatestFeesForClinic,
} from "@/lib/models";
import { canDeleteRecords } from "@/lib/permissions";
import DashboardClient from "./DashboardClient";
import { getScanningConfig, isScanningAvailable } from "@/lib/scanning";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const payload = token ? verifyToken(token) : null;

  if (!payload) {
    redirect("/login");
  }

  const clinic = getClinicById(payload.clinicId);
  if (!clinic) {
    redirect("/login");
  }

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
  // Old pre-multi-user tokens have no userId; treat them as no
  // delete rights (the API would refuse them anyway).
  const currentUser = payload.userId ? getUserById(payload.userId) : undefined;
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
