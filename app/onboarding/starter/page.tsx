import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth";
import { getClinicById } from "@/lib/models";
import StarterListClient from "./StarterListClient";

export default async function StarterListPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const payload = token ? verifyToken(token) : null;
  if (!payload) redirect("/login");

  const clinic = getClinicById(payload.clinicId);
  if (!clinic) redirect("/login");

  return <StarterListClient regulator={clinic.authority} />;
}
