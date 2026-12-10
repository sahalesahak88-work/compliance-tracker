// Renewal stage tracking and document type sniffing.
//
// lib/db.ts opens dev.db in the current working directory, so each run
// switches into a fresh temp folder before importing it.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { sniffMimeType } from "@/lib/storage";

type Models = typeof import("@/lib/models");
type Db = typeof import("@/lib/db").default;

let models: Models;
let db: Db;
let tmpDir: string;
const originalCwd = process.cwd();

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "compliance-tracker-renewals-"));
  process.chdir(tmpDir);
  models = await import("@/lib/models");
  db = (await import("@/lib/db")).default;
});

afterAll(() => {
  db.close();
  process.chdir(originalCwd);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function newLicense() {
  const clinic = models.createClinic({
    name: "Clinic",
    authority: "DHA",
    email: `c${Math.random()}@example.com`,
    hashedPassword: "x",
  });
  return models.createLicense({ clinicId: clinic.id, name: "Facility License", expiryDate: "2027-01-01" });
}

describe("renewal tracking", () => {
  it("keeps one open renewal per item", () => {
    const license = newLicense();
    const a = models.startRenewal(license);
    const b = models.startRenewal(license);
    expect(b.id).toBe(a.id);
    expect(a.stage).toBe("preparing");
  });

  it("stamps skipped stages going forward and clears them going back", () => {
    const license = newLicense();
    let r = models.startRenewal(license);
    r = models.updateRenewal(r, { stage: "approved", checklist: [2, 0, 2] });
    expect(r.checklist).toBe("[0,2]");
    expect([r.submittedAt, r.paidAt, r.approvedAt].every(Boolean)).toBe(true);
    r = models.updateRenewal(r, { stage: "submitted" });
    expect(r.submittedAt).toBeTruthy();
    expect(r.paidAt).toBeNull();
    expect(r.approvedAt).toBeNull();
  });

  it("completes the open renewal when the item is renewed", () => {
    const license = newLicense();
    models.startRenewal(license);
    models.renewLicense(license.id, "2028-01-01");
    expect(models.getOpenRenewal(license.id)).toBeUndefined();
    const [done] = models.getRenewalsForLicense(license.id);
    expect(done.stage).toBe("completed");
    expect(done.completedAt).toBeTruthy();
    expect(models.getLicenseById(license.id)!.expiryDate).toBe("2028-01-01");
  });
});

describe("sniffMimeType", () => {
  it("recognises allowed types by their leading bytes", () => {
    expect(sniffMimeType(Buffer.from("%PDF-1.7\n"))).toBe("application/pdf");
    expect(sniffMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
  });

  it("rejects anything else, whatever its name", () => {
    expect(sniffMimeType(Buffer.from("<script>alert(1)</script>"))).toBeNull();
  });
});
