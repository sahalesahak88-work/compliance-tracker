import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClinic, requireUser } from "@/lib/session";
import { canDeleteRecords } from "@/lib/permissions";
import { getLicenseDocument, deleteLicenseDocument } from "@/lib/models";
import { readFile, removeFile } from "@/lib/storage";

type Params = { params: Promise<{ id: string; docId: string }> };

// Looks the document up scoped to the caller's clinic and the item in
// the URL, so a guessed id from another clinic is just "not found".
async function findDocument(req: NextRequest, { params }: Params) {
  const clinic = getAuthenticatedClinic(req);
  if (!clinic) return { error: NextResponse.json({ error: "Not authenticated." }, { status: 401 }) };
  const { id, docId } = await params;
  const doc = getLicenseDocument(docId);
  if (!doc || doc.clinicId !== clinic.id || doc.licenseId !== id) {
    return { error: NextResponse.json({ error: "Document not found." }, { status: 404 }) };
  }
  return { doc };
}

// Streams the file back. Opens inline (browser PDF/image viewer) by
// default; ?download=1 forces a save dialog.
export async function GET(req: NextRequest, ctx: Params) {
  const { doc, error } = await findDocument(req, ctx);
  if (error) return error;

  const data = await readFile(doc.clinicId, doc.id);
  if (!data) {
    return NextResponse.json({ error: "File is missing from storage." }, { status: 410 });
  }

  const disposition = req.nextUrl.searchParams.get("download") ? "attachment" : "inline";
  const asciiName = doc.fileName.replace(/[^\x20-\x7e]/g, "_");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

// Deleting a file is a record delete, so like license/category
// deletes it is limited to clinic owners and admins.
export async function DELETE(req: NextRequest, ctx: Params) {
  const auth = requireUser(req, canDeleteRecords);
  if (auth instanceof NextResponse) return auth;
  const { doc, error } = await findDocument(req, ctx);
  if (error) return error;

  deleteLicenseDocument(doc, { id: auth.user.id, name: auth.user.name });
  await removeFile(doc.clinicId, doc.id);
  return NextResponse.json({ success: true });
}
