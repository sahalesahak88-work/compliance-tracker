import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getAuthenticatedClinic, getRequestActor } from "@/lib/session";
import {
  getLicenseById,
  getLicenseDocuments,
  createLicenseDocument,
  DOCUMENT_KINDS,
} from "@/lib/models";
import { saveFile, sniffMimeType, ALLOWED_DOCUMENT_TYPES, MAX_DOCUMENT_SIZE } from "@/lib/storage";

// Files attached to one tracked item. GET lists them, POST uploads
// one (multipart form: `file`, optional `kind`).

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
  return NextResponse.json(getLicenseDocuments(id));
}

// Keep the original name for display/download, minus anything that
// could be read as a path or break the Content-Disposition header.
function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() || "document";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"]/g, "").trim().slice(0, 200);
  return cleaned || "document";
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const clinic = getAuthenticatedClinic(req);
  if (!clinic) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  const { id } = await params;
  const license = getLicenseById(id);
  if (!license || license.clinicId !== clinic.id) {
    return NextResponse.json({ error: "License not found." }, { status: 404 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected a file upload." }, { status: 400 });
  }
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_DOCUMENT_SIZE) {
    return NextResponse.json({ error: "File must be between 1 byte and 10MB." }, { status: 400 });
  }

  const data = Buffer.from(await file.arrayBuffer());
  const mimeType = sniffMimeType(data);
  if (!mimeType || !ALLOWED_DOCUMENT_TYPES.includes(mimeType)) {
    return NextResponse.json(
      { error: "Unsupported file type. Please upload a PDF, JPG, PNG, or WEBP." },
      { status: 400 }
    );
  }

  const rawKind = formData.get("kind");
  const kind =
    typeof rawKind === "string" && (DOCUMENT_KINDS as readonly string[]).includes(rawKind) ? rawKind : "license";

  const documentId = randomUUID();
  await saveFile(clinic.id, documentId, data);
  const doc = createLicenseDocument({
    id: documentId,
    licenseId: id,
    clinicId: clinic.id,
    fileName: cleanFileName(file.name),
    mimeType,
    size: data.length,
    kind,
    actor: getRequestActor(req),
  });
  return NextResponse.json(doc, { status: 201 });
}
