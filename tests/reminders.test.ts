// Tests for the reminder date window used by scripts/send-reminders.ts.
//
// lib/db.ts opens dev.db in the current working directory, so each run
// switches into a fresh temp folder before importing it.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

type Models = typeof import("@/lib/models");
type Db = typeof import("@/lib/db").default;

let models: Models;
let db: Db;
let clinicId: string;
let tmpDir: string;
const originalCwd = process.cwd();

// SQLite's date('now') is UTC, so build dates in UTC too.
function dateInDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addLicense(name: string, daysFromToday: number) {
  return models.createLicense({ clinicId, name, expiryDate: dateInDays(daysFromToday) });
}

function namesNeedingReminder(days: 90 | 60 | 30 | 7): string[] {
  return models
    .getLicensesNeedingReminder(days)
    .map((l) => l.name)
    .sort();
}

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "compliance-tracker-test-"));
  process.chdir(tmpDir);
  models = await import("@/lib/models");
  db = (await import("@/lib/db")).default;
});

afterAll(() => {
  db.close();
  process.chdir(originalCwd);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

beforeEach(() => {
  db.exec("DELETE FROM licenses");
  db.exec("DELETE FROM clinics");
  clinicId = models.createClinic({
    name: "Test Clinic",
    authority: "DHA",
    email: "clinic@example.com",
    hashedPassword: "x",
  }).id;
});

describe("getLicensesNeedingReminder", () => {
  it("includes items due within the window, including today and the last day", () => {
    addLicense("today", 0);
    addLicense("in 7 days", 7);
    addLicense("in 30 days", 30);
    addLicense("in 31 days", 31);

    expect(namesNeedingReminder(30)).toEqual(["in 30 days", "in 7 days", "today"]);
    expect(namesNeedingReminder(7)).toEqual(["in 7 days", "today"]);
  });

  it("leaves out items beyond the window", () => {
    addLicense("in 91 days", 91);
    expect(namesNeedingReminder(90)).toEqual([]);
  });

  it("leaves out items that have already expired", () => {
    addLicense("yesterday", -1);
    expect(namesNeedingReminder(90)).toEqual([]);
  });

  it("returns the clinic's email and name for the email", () => {
    addLicense("in 5 days", 5);
    const [row] = models.getLicensesNeedingReminder(7);
    expect(row.clinicEmail).toBe("clinic@example.com");
    expect(row.clinicName).toBe("Test Clinic");
  });

  it("skips a threshold once markReminded has recorded it", () => {
    const license = addLicense("in 20 days", 20);
    models.markReminded(license.id, 30);

    expect(namesNeedingReminder(30)).toEqual([]);
    // Other thresholds are tracked separately.
    expect(namesNeedingReminder(60)).toEqual(["in 20 days"]);
  });

  it("starts a fresh countdown after renewal", () => {
    const license = addLicense("in 20 days", 20);
    for (const days of [90, 60, 30] as const) models.markReminded(license.id, days);

    models.renewLicense(license.id, dateInDays(25));

    expect(namesNeedingReminder(30)).toEqual(["in 20 days"]);
    expect(namesNeedingReminder(90)).toEqual(["in 20 days"]);
  });
});
