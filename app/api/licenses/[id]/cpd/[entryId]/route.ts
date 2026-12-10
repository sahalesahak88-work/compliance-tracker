import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { deleteCpdEntry, getCpdEntry } from "@/lib/models";

type Params = { params: Promise<{ id: string; entryId: string }> };

// Remove a logged CPD activity. Any team member can, same as adding.
export async function DELETE(req: NextRequest, { params }: Params) {
  const auth = requireUser(req);
  if (auth instanceof NextResponse) return auth;
  const { user, clinic } = auth;

  const { id, entryId } = await params;
  const entry = getCpdEntry(entryId);
  if (!entry || entry.licenseId !== id || entry.clinicId !== clinic.id) {
    return NextResponse.json({ error: "Entry not found." }, { status: 404 });
  }
  deleteCpdEntry(entry, { id: user.id, name: user.name });
  return NextResponse.json({ ok: true });
}
