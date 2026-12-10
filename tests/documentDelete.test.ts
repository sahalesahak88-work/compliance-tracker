// Deleting an attached document is limited to clinic owners and
// admins, the same as deleting an item. Members get a 403 and the
// file stays.
//
// lib/db.ts opens dev.db in the current working directory, so the run
// switches into a fresh temp folder before importing it.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import { NextRequest } from "next/server";

type Models = typeof import("@/lib/models");
type Auth = typeof import("@/lib/auth");
type Storage = typeof import("@/lib/storage");
type Route = typeof import("@/app/api/licenses/[id]/documents/[docId]/route");
type Db = typeof import("@/lib/db").default;

let models: Models;
let auth: Auth;
let storage: Storage;
let route: Route;
let db: Db;
let tmpDir: string;
const originalCwd = process.cwd();

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "compliance-tracker-docdelete-"));
  process.chdir(tmpDir);
  models = await import("@/lib/models");
  auth = await import("@/lib/auth");
  storage = await import("@/lib/storage");
  route = await import("@/app/api/licenses/[id]/documents/[docId]/route");
  db = (await import("@/lib/db")).default;
});

afterAll(() => {
  db.close();
  process.chdir(originalCwd);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function setup() {
  const clinic = models.createClinic({
    name: "Clinic",
    authority: "DHA",
    email: `c${Math.random()}@example.com`,
    hashedPassword: "x",
  });
  const makeUser = (role: "owner" | "admin" | "member") =>
    models.createUser({
      clinicId: clinic.id,
      name: role,
      email: `${role}${Math.random()}@example.com`,
      hashedPassword: "x",
      role,
    });
  const license = models.createLicense({ clinicId: clinic.id, name: "Trade license", expiryDate: "2027-01-01" });
  const docId = randomUUID();
  models.createLicenseDocument({
    id: docId,
    licenseId: license.id,
    clinicId: clinic.id,
    fileName: "license.pdf",
    mimeType: "application/pdf",
    size: 4,
    kind: "license",
  });
  await storage.saveFile(clinic.id, docId, Buffer.from("%PDF"));
  return { clinic, license, docId, makeUser };
}

function del(user: { clinicId: string; id: string; sessionVersion: number }, licenseId: string, docId: string) {
  const token = auth.createToken(user.clinicId, user.id, user.sessionVersion);
  const req = new NextRequest(`http://localhost/api/licenses/${licenseId}/documents/${docId}`, {
    method: "DELETE",
    headers: { cookie: `token=${token}` },
  });
  return route.DELETE(req, { params: Promise.resolve({ id: licenseId, docId }) });
}

describe("DELETE /api/licenses/[id]/documents/[docId]", () => {
  it("refuses members and keeps the file", async () => {
    const { clinic, license, docId, makeUser } = await setup();
    const res = await del(makeUser("member"), license.id, docId);
    expect(res.status).toBe(403);
    expect(models.getLicenseDocument(docId)).toBeTruthy();
    expect(await storage.readFile(clinic.id, docId)).not.toBeNull();
  });

  it.each(["owner", "admin"] as const)("lets an %s delete the file", async (role) => {
    const { clinic, license, docId, makeUser } = await setup();
    const res = await del(makeUser(role), license.id, docId);
    expect(res.status).toBe(200);
    expect(models.getLicenseDocument(docId)).toBeFalsy();
    expect(await storage.readFile(clinic.id, docId)).toBeNull();
  });
});
