import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveSessionToken } from "@/lib/session";
import { getEnabledCategoryTypeKeys, getUsersForClinic, getUserWeeklyDigest } from "@/lib/models";
import { LOCALE_COOKIE, parseLocale } from "@/lib/locale";
import SettingsClient from "./SettingsClient";
import { getScanningConfig } from "@/lib/scanning";

export default async function SettingsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const session = resolveSessionToken(token);
  if (!session) {
    redirect("/login");
  }
  const { user: currentUser, clinic } = session;

  const enabledTypeKeys = getEnabledCategoryTypeKeys(clinic.id);
  const scanningConfig = getScanningConfig();
  const teamMembers = getUsersForClinic(clinic.id).map(({ password: _password, ...rest }) => rest);

  // Never pass password hashes down to a client component — they'd
  // get serialized into the page's HTML/RSC payload.
  const { password: _clinicPassword, ...clinicWithoutPassword } = clinic;
  const { password: _userPassword, ...currentUserWithoutPassword } = currentUser;

  return (
    <SettingsClient
      clinic={clinicWithoutPassword}
      currentUser={currentUserWithoutPassword}
      enabledTypeKeys={enabledTypeKeys}
      initialTeamMembers={teamMembers}
      weeklyDigest={getUserWeeklyDigest(currentUser.id)}
      initialLocale={parseLocale(cookieStore.get(LOCALE_COOKIE)?.value)}
      scanning={{
        enabled: clinic.documentScanning === 1,
        providerLabel: scanningConfig.providerLabel,
        unavailableReason: scanningConfig.unavailableReason,
      }}
    />
  );
}
