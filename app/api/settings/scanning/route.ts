import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/session";
import { setClinicDocumentScanning } from "@/lib/models";
import { getScanningConfig } from "@/lib/scanning";

// Clinic-wide switch for document scanning. Owner/admin only, since
// it decides whether the whole team's uploads may leave the app.
export async function PATCH(req: NextRequest) {
  const session = getAuthenticatedUser(req);
  if (!session) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  if (session.user.role !== "owner" && session.user.role !== "admin") {
    return NextResponse.json({ error: "Only owners and admins can change this." }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "enabled must be true or false." }, { status: 400 });
  }
  const config = getScanningConfig();
  if (body.enabled && !config.provider) {
    return NextResponse.json({ error: config.unavailableReason }, { status: 409 });
  }
  setClinicDocumentScanning(session.clinic.id, body.enabled);
  return NextResponse.json({ enabled: body.enabled });
}
