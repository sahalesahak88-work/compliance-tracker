import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveSessionToken } from "@/lib/session";
import StarterListClient from "./StarterListClient";

export default async function StarterListPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const session = resolveSessionToken(token);
  if (!session) redirect("/login");
  const { clinic } = session;

  return <StarterListClient regulator={clinic.authority} />;
}
