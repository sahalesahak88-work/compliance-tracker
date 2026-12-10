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

function addLicense(name: string, daysFromToday: number, extra: { number?: string; authority?: string } = {}) {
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

  it("keeps following up every 30 days while a license stays expired", async () => {
    const lic = addLicense("Trade license", -1, { authority: "DET" });
    expect((await run()).subjects).toEqual(["Expired: Trade license expired yesterday"]);
    expect((await run(dateInDays(10))).subjects).toEqual([]);
    expect((await run(dateInDays(29))).subjects).toEqual(["Still expired: Trade license (30 days)"]);
    expect((await run(dateInDays(30))).subjects).toEqual([]);
    expect((await run(dateInDays(59))).subjects).toEqual(["Still expired: Trade license (60 days)"]);

    models.renewLicense(lic.id, dateInDays(400));
    expect((await run(dateInDays(89))).subjects).toEqual([]);
  });

  it("does not send missed follow-ups for a license added long after expiry", async () => {
    addLicense("Forgotten", -75);
    expect((await run()).subjects).toEqual(["Expired: Forgotten expired 75 days ago"]);
    expect((await run(dateInDays(10))).subjects).toEqual([]);
    expect((await run(dateInDays(15))).subjects).toEqual(["Still expired: Forgotten (90 days)"]);
  });

  it("shows the MOHAP fine and cancellation date, and stops after cancellation", async () => {
    // Expired 1 Dec 2026, so MOHAP cancels it on 1 Jun 2027.
    const lic = addLicense("Facility license", -9, { authority: "MOHAP" });
    const r = models.startRenewal(lic);
    models.updateRenewal(r, { feeAmount: "AED 10,000" });

    const first = await run();
    expect(first.subjects).toEqual(["Expired: Facility license expired 9 days ago"]);
    expect(first.sent[0].html).toContain("AED 2,500");
    expect(first.sent[0].html).toContain("1 Jun 2027");

    // 30 days late: still one period. 31 days late would be two.
    const second = await run(dateInDays(21));
    expect(second.subjects).toEqual(["Still expired: Facility license (30 days), est. fine AED 2,500"]);

    // Last monthly follow-up before cancellation, then the cancellation notice.
    expect((await run("2027-05-30")).subjects).toEqual([
      "Still expired: Facility license (180 days), est. fine AED 15,000",
    ]);

    // 1 Jun 2027 is the cancellation day: fine capped at 6 x 25%.
    const cancelled = await run("2027-06-01");
    expect(cancelled.subjects).toEqual(["Cancelled: Facility license was not renewed within 6 months"]);
    expect(cancelled.sent[0].html).toContain("AED 15,000");
    expect((await run("2027-07-15")).subjects).toEqual([]);
  });

  it("retries a failed follow-up on the next run", async () => {
    addLicense("Flaky", -1);
    await run();
    const failed = await run(dateInDays(29), () => true);
    expect(failed.result.failed).toHaveLength(1);
    expect((await run(dateInDays(30))).subjects).toEqual(["Still expired: Flaky (31 days)"]);
  });
});
