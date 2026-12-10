// File storage for uploaded documents (license PDFs, receipts...).
//
// Files are written to local disk under UPLOAD_DIR (default
// ./uploads, gitignored), one folder per clinic. This is the only
// place that touches the bytes, so swapping to S3 / Vercel Blob /
// Supabase Storage for a hosted deploy means changing just these
// three functions. Note: serverless hosts like Vercel have a
// read-only, ephemeral filesystem — local disk is fine for a single
// server or Codespaces, not for Vercel.

import { promises as fs } from "fs";
import path from "path";

const UPLOAD_DIR = path.resolve(
  /*turbopackIgnore: true*/ process.env.UPLOAD_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "uploads")
);

// Ids are server-generated UUIDs, but guard anyway so a bad value can
// never escape the upload folder.
function filePath(clinicId: string, documentId: string): string {
  if (!/^[A-Za-z0-9-]+$/.test(clinicId) || !/^[A-Za-z0-9-]+$/.test(documentId)) {
    throw new Error("Invalid storage key.");
  }
  return path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, clinicId, documentId);
}

export async function saveFile(clinicId: string, documentId: string, data: Buffer): Promise<void> {
  const target = filePath(clinicId, documentId);
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(target), { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ target, data);
}

export async function readFile(clinicId: string, documentId: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(/*turbopackIgnore: true*/ filePath(clinicId, documentId));
  } catch {
    return null;
  }
}

export async function removeFile(clinicId: string, documentId: string): Promise<void> {
  try {
    await fs.unlink(/*turbopackIgnore: true*/ filePath(clinicId, documentId));
  } catch {
    // already gone — nothing to do
  }
}

// What we accept: the same types the scan-to-autofill route reads.
export const ALLOWED_DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024; // 10MB

// Check the file's leading bytes, not just the browser-supplied MIME
// type, so a renamed HTML/JS file can't be stored and later served
// back as a "PDF".
export function sniffMimeType(data: Buffer): string | null {
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") {
    return "image/webp";
  }
  return null;
}
