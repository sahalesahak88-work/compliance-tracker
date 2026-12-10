import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { resolveSessionToken } from "@/lib/session";

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const session = resolveSessionToken(token);

  redirect(session ? "/dashboard" : "/login");
}
