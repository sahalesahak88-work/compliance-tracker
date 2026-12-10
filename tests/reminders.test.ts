// Tests for the renewal reminder run in lib/reminders.ts.
//
// lib/db.ts opens dev.db in the current working directory, so each run
// switches into a fresh temp folder before importing it. Runs use a
// fixed "today" and a fake sender, so no clock or email is involved.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

type Models = typeof import("@/lib/models");
type Reminders = typeof import("@/lib/reminders");
type Db = typeof import("@/lib/db").default;
type ReminderEmail = import("@/lib/reminders").ReminderEmail;

let models: Models;
let reminders: Reminders;
let db: Db;
let clinicId: string;
let tmpDir: string;
const originalCwd = process.cwd();

const TODAY = "2026-12-10";

function dateInDays(days: number, from = TODAY): string {
  const [y, m, d] = from.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function addLicense(name: string, daysFromToday: number, extra: { number?: string } = {}) {
  return models.createLicense({ clinicId, name, expiryDate: dateInDays(daysFromToday), ...extra });
}

async function run(today = TODAY, fail: (e: ReminderEmail) => boolean = () => false) {
  const sent: ReminderEmail[] = [];
  const result = await reminders.runReminders(async (email) => {
    if (fail(email)) throw new Error("send failed");
    sent.push(email);
  }, today);
  return { sent, subjects: sent.map((e) => e.subject).sort(), result };
}

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "compliance-tracker-test-"));
  process.chdir(tmpDir);
  models = await import("@/lib/models");
  reminders = await import("@/lib/reminders");
  db = (await import("@/lib/db")).default;
});

afterAll(() => {
  db.close();
  process.chdir(originalCwd);
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

beforeEach(() => {
  db.exec("DELETE FROM licenses");
  db.exec("DELETE FROM users");
  db.exec("DELETE FROM clinics");
  clinicId = models.createClinic({
    name: "Test <Clinic> & Co",
    authority: "DHA",
    email: "clinic@example.com",
    hashedPassword: "x",
  }).id;
  models.createUser({ clinicId, name: "Owner", email: "CLINIC@example.com", hashedPassword: "x", role: "owner" });
  models.createUser({ clinicId, name: "Nurse", email: "nurse@example.com", hashedPassword: "x", role: "member" });
});

describe("tierForDaysLeft", () => {
  it("picks the smallest tier the days left fit in", () => {
    expect(reminders.tierForDaysLeft(91)).toBeNull();
    expect(reminders.tierForDaysLeft(90)).toBe(90);
    expect(reminders.tierForDaysLeft(50)).toBe(60);
    expect(reminders.tierForDaysLeft(8)).toBe(30);
    expect(reminders.tierForDaysLeft(0)).toBe(7);
    expect(reminders.tierForDaysLeft(-1)).toBe("expired");
  });

  it("counts days in UAE time by default", () => {
    expect(reminders.todayInTimeZone("Asia/Dubai", new Date("2026-12-10T21:00:00Z"))).toBe("2026-12-11");
  });
});

describe("runReminders", () => {
  it("sends only the tier that applies today, with the real days left", async () => {
    addLicense("Late added", 50);
    addLicense("Far away", 91);
    const { subjects } = await run();
    expect(subjects).toEqual(["Late added expires in 50 days"]);
  });

  it("sends to the clinic email and every team member, de-duplicated", async () => {
    addLicense("Permit", 5);
    const { sent } = await run();
    expect(sent[0].to.map((e) => e.toLowerCase()).sort()).toEqual(["clinic@example.com", "nurse@example.com"]);
  });

  it("escapes user-entered text in the email body", async () => {
    addLicense("<b>Pharmacy</b>", 5, { number: "A&1" });
    const { sent } = await run();
    expect(sent[0].html).not.toContain("<b>Pharmacy");
    expect(sent[0].html).toContain("&lt;b&gt;Pharmacy&lt;/b&gt;");
    expect(sent[0].html).toContain("A&amp;1");
    expect(sent[0].html).toContain("Test &lt;Clinic&gt; &amp; Co");
  });

  it("sends one notice once a license has expired", async () => {
    addLicense("Old", -3);
    expect((await run()).subjects).toEqual(["Expired: Old expired 3 days ago"]);
    expect((await run()).subjects).toEqual([]);
  });

  it("never sends the same tier twice, and sends the next tier later", async () => {
    addLicense("Permit", 50);
    await run();
    expect((await run()).subjects).toEqual([]);
    expect((await run(dateInDays(21))).subjects).toEqual(["Urgent: Permit expires in 29 days"]);
  });

  it("retries a failed send on the next run", async () => {
    addLicense("Flaky", 5);
    const first = await run(TODAY, () => true);
    expect(first.result.failed).toHaveLength(1);
    expect((await run()).subjects).toEqual(["Urgent: Flaky expires in 5 days"]);
  });

  it("starts a fresh countdown after renewal or an expiry edit", async () => {
    const renewed = addLicense("Renewed", -2);
    const edited = addLicense("Edited", 20);
    await run();

    models.renewLicense(renewed.id, dateInDays(25));
    models.updateLicense(edited.id, { expiryDate: dateInDays(6) });

    expect((await run()).subjects).toEqual([
      "Urgent: Edited expires in 6 days",
      "Urgent: Renewed expires in 25 days",
    ]);
  });
});
