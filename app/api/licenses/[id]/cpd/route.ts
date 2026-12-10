import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClinic, requireUser } from "@/lib/session";
import { createCpdEntry, getCpdEntries, getLicenseById } from "@/lib/models";
import { parsePoints } from "@/lib/cpd";

// CPD / CME activities logged against a staff credential. GET lists
// them, POST adds one: { activityDate, title, provider?, points, inSpecialty? }.

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const clinic = getAuthenticatedClinic(req);
  if (!clinic) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  const { id } = await params;
  const license = getLicenseById(id);
  if (!license || license.clinicId !== clinic.id) {
    return NextResponse.json({ error: "License not found." }, { status: 404 });
  }
  return NextResponse.json(getCpdEntries(id));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = requireUser(req);
  if (auth instanceof NextResponse) return auth;
  const { user, clinic } = auth;

  const { id } = await params;
  const license = getLicenseById(id);
  if (!license || license.clinicId !== clinic.id) {
    return NextResponse.json({ error: "License not found." }, { status: 404 });
  }
  if (license.typeKey !== "staff_credential") {
    return NextResponse.json({ error: "CPD can only be logged on staff credentials." }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const activityDate = typeof body.activityDate === "string" ? body.activityDate.slice(0, 10) : "";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
  const provider = typeof body.provider === "string" && body.provider.trim() ? body.provider.trim().slice(0, 200) : null;
  const points = parsePoints(body.points);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(activityDate) || Number.isNaN(Date.parse(activityDate))) {
    return NextResponse.json({ error: "Enter the activity date." }, { status: 400 });
  }
  if (!title) {
    return NextResponse.json({ error: "Enter the activity name." }, { status: 400 });
  }
  if (points === null || points > 500) {
    return NextResponse.json({ error: "Points must be a number between 0 and 500." }, { status: 400 });
  }

  const entry = createCpdEntry({
    licenseId: id,
    clinicId: clinic.id,
    activityDate,
    title,
    provider,
    points,
    inSpecialty: body.inSpecialty !== false,
    actor: { id: user.id, name: user.name },
  });
  return NextResponse.json(entry);
}
