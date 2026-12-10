import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { resolveSessionToken } from "@/lib/session";
import {
  getLicenseById,
  getLicenseHistory,
  getCategoriesForClinic,
  getLicenseDocuments,
  getCpdEntries,
  getRenewalsForLicense,
} from "@/lib/models";
import { getChecklistFor } from "@/lib/renewalChecklists";
import { canDeleteRecords } from "@/lib/permissions";
import LicenseDetailClient from "./LicenseDetailClient";

export default async function LicenseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const session = resolveSessionToken(token);
  if (!session) {
    redirect("/login");
  }
  const { clinic, user: currentUser } = session;

  const { id } = await params;
  const license = getLicenseById(id);

  // Same "not found" treatment whether the id doesn't exist at all
  // or belongs to a different clinic — a stale/guessed id from
  // another clinic shouldn't distinguish those two cases.
  if (!license || license.clinicId !== clinic.id) {
    notFound();
  }

  const history = getLicenseHistory(id);
  const categories = getCategoriesForClinic(clinic.id);
  const categoryName = categories.find((c) => c.id === license.categoryId)?.name ?? null;
  const canDelete = canDeleteRecords(currentUser?.role);

  const renewals = getRenewalsForLicense(id);
  const openRenewal = renewals.find((r) => r.stage !== "completed" && r.stage !== "cancelled") ?? null;

  return (
    <LicenseDetailClient
      initialLicense={license}
      initialHistory={history}
      categoryName={categoryName}
      initialDocuments={getLicenseDocuments(id)}
      initialCpdEntries={license.typeKey === "staff_credential" ? getCpdEntries(id) : []}
      initialRenewal={{
        open: openRenewal,
        past: renewals.filter((r) => r !== openRenewal),
        checklist: getChecklistFor(license.typeKey),
      }}
      canDelete={canDelete}
    />
  );
}
