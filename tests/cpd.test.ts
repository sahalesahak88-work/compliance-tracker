import { describe, expect, it } from "vitest";
import { annualTargetFor, cycleYearsFor, describeCpdStatus, getCpdStatus, parsePoints } from "@/lib/cpd";
import { buildReminderEmail } from "@/lib/reminders";
import { getChecklistFor } from "@/lib/renewalChecklists";

const nurse = {
  authority: "DHA",
  profession: "Nurse / Midwife",
  issuedDate: "2026-01-01",
  expiryDate: "2027-01-01",
};

describe("annualTargetFor", () => {
  it("uses the DHA table by profession", () => {
    expect(annualTargetFor({ ...nurse }).points).toBe(20);
    expect(annualTargetFor({ ...nurse, profession: "Physician" }).points).toBe(40);
    expect(annualTargetFor({ ...nurse, profession: "Allied health" }).points).toBe(10);
  });

  it("has no target for authorities without a verified rule unless the clinic sets one", () => {
    expect(annualTargetFor({ ...nurse, authority: "MOHAP" }).points).toBeNull();
    expect(annualTargetFor({ ...nurse, authority: "MOHAP", cpdRequiredPoints: "30" })).toEqual({
      points: 30,
      source: "custom",
    });
  });
});

describe("cycleYearsFor", () => {
  it("rounds the license length to 1-3 years", () => {
    expect(cycleYearsFor("2026-01-01", "2027-01-01")).toBe(1);
    expect(cycleYearsFor("2025-01-01", "2027-01-01")).toBe(2);
    expect(cycleYearsFor("2020-01-01", "2027-01-01")).toBe(3);
    expect(cycleYearsFor(null, "2027-01-01")).toBe(1);
  });
});

describe("parsePoints", () => {
  it("accepts positive numbers only", () => {
    expect(parsePoints("12.5")).toBe(12.5);
    expect(parsePoints("abc")).toBeNull();
    expect(parsePoints("0")).toBeNull();
    expect(parsePoints(null)).toBeNull();
  });
});

describe("getCpdStatus", () => {
  it("multiplies the target by license years (DHA 3-year physician = 120)", () => {
    const s = getCpdStatus(
      { authority: "DHA", profession: "Physician", issuedDate: "2024-01-01", expiryDate: "2027-01-01" },
      [],
      "2024-01-01"
    );
    expect(s.target).toBe(120);
    expect(s.state).toBe("on_track");
  });

  it("is behind when points lag an even pace, and ignores entries outside the cycle", () => {
    const entries = [
      { activityDate: "2025-12-01", points: 15, inSpecialty: 1 }, // before cycle
      { activityDate: "2026-03-01", points: 4, inSpecialty: 1 },
    ];
    const s = getCpdStatus(nurse, entries, "2026-10-01");
    expect(s.earned).toBe(4);
    expect(s.state).toBe("behind");
    expect(s.remaining).toBe(16);
    expect(describeCpdStatus(s)).toContain("4 of 20 CPD points logged, 16 still needed");
  });

  it("needs 70% in the specialty for DHA before it counts as met", () => {
    const general = [{ activityDate: "2026-05-01", points: 20, inSpecialty: 0 }];
    expect(getCpdStatus(nurse, general, "2026-06-01").state).not.toBe("complete");
    expect(getCpdStatus(nurse, general, "2026-06-01").specialtyShortfall).toBe(14);

    const mixed = [
      { activityDate: "2026-05-01", points: 14, inSpecialty: 1 },
      { activityDate: "2026-05-02", points: 6, inSpecialty: 0 },
    ];
    expect(getCpdStatus(nurse, mixed, "2026-06-01").state).toBe("complete");
  });

  it("reports no target when nothing is set", () => {
    const s = getCpdStatus({ expiryDate: "2027-01-01" }, [], "2026-06-01");
    expect(s.state).toBe("no_target");
    expect(s.cycleStart).toBe("2026-01-01");
  });
});

describe("reminder email", () => {
  const license = { id: "x", name: "Nursing license", number: null, expiryDate: "2027-01-01" };

  it("adds CPD progress and flags it in the subject when behind", () => {
    const cpd = getCpdStatus(nurse, [{ activityDate: "2026-03-01", points: 4, inSpecialty: 1 }], "2026-10-03");
    const email = buildReminderEmail(license, "Clinic", 90, 90, ["a@b.c"], "", null, cpd);
    expect(email.subject).toContain("(CPD behind)");
    expect(email.html).toContain("16 still needed");
  });

  it("leaves CPD out once the target is met", () => {
    const cpd = getCpdStatus(nurse, [{ activityDate: "2026-03-01", points: 20, inSpecialty: 1 }], "2026-10-03");
    const email = buildReminderEmail(license, "Clinic", 90, 90, ["a@b.c"], "", null, cpd);
    expect(email.subject).not.toContain("CPD");
    expect(email.html).not.toContain("CPD:");
  });
});

describe("staff checklist", () => {
  it("states the DHA CPD numbers instead of a vague note", () => {
    const item = getChecklistFor("staff_credential").find((i) => i.text.includes("CPD"));
    expect(item?.note).toContain("40 points a year");
  });
});

describe("review fixes", () => {
  it("doesn't count future-dated activities yet", () => {
    const s = getCpdStatus(nurse, [{ activityDate: "2026-12-01", points: 20, inSpecialty: 1 }], "2026-06-01");
    expect(s.earned).toBe(0);
  });

  it("keeps the DHA 70% specialty rule when the clinic sets its own target", () => {
    const s = getCpdStatus(
      { ...nurse, cpdRequiredPoints: "20" },
      [{ activityDate: "2026-05-01", points: 20, inSpecialty: 0 }],
      "2026-06-01"
    );
    expect(s.state).not.toBe("complete");
  });

  it("starts a new cycle after renewal so old points don't count again", () => {
    const renewed = { ...nurse, cpdCycleStart: "2027-01-01", expiryDate: "2028-01-01" };
    const s = getCpdStatus(renewed, [{ activityDate: "2026-05-01", points: 20, inSpecialty: 1 }], "2027-02-01");
    expect(s.cycleStart).toBe("2027-01-01");
    expect(s.cycleYears).toBe(1);
    expect(s.earned).toBe(0);
  });
});
