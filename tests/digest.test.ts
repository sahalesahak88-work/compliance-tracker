// Weekly digest bucketing and rendering (pure functions, no DB).

import { describe, expect, it } from "vitest";
import { buildClinicDigest, daysUntil, digestIsEmpty, digestSubject, renderDigestHtml } from "@/lib/digest";
import type { License, Renewal } from "@/lib/models";

const today = new Date(Date.UTC(2026, 11, 10)); // 10 Dec 2026

function lic(id: string, expiryDate: string, name = id): License {
  return { id, name, expiryDate, typeKey: "license_permit" } as License;
}

describe("daysUntil", () => {
  it("counts whole calendar days in UTC", () => {
    expect(daysUntil("2026-12-10", today)).toBe(0);
    expect(daysUntil("2026-12-11", today)).toBe(1);
    expect(daysUntil("2026-12-09", today)).toBe(-1);
    expect(daysUntil("2027-03-10", today)).toBe(90);
  });
});

describe("buildClinicDigest", () => {
  const clinic = { id: "c1", name: "Clinic <One>" };

  it("buckets expired, <=30 and 31-90 days and drops later items", () => {
    const d = buildClinicDigest(
      clinic,
      [
        lic("late", "2027-06-01"),
        lic("in90", "2027-03-10"),
        lic("in31", "2027-01-10"),
        lic("in30", "2027-01-09"),
        lic("today", "2026-12-10"),
        lic("expired", "2026-12-01"),
      ],
      {},
      today
    );
    expect(d.expired.map((i) => i.id)).toEqual(["expired"]);
    expect(d.within30.map((i) => i.id)).toEqual(["today", "in30"]);
    expect(d.within90.map((i) => i.id)).toEqual(["in31", "in90"]);
    expect(digestSubject(d)).toBe("Weekly compliance digest: 1 expired, 2 due within 30 days, 2 due within 90 days");
  });

  it("shows each item's open renewal stage", () => {
    const d = buildClinicDigest(clinic, [lic("a", "2026-12-20")], { a: { stage: "paid" } as Renewal }, today);
    expect(d.within30[0].renewalStage).toBe("paid");
    expect(d.inProgressCount).toBe(1);
    expect(renderDigestHtml(d, "https://app.example.com")).toContain("Renewal: Fees paid");
  });

  it("is empty when nothing is due within 90 days", () => {
    expect(digestIsEmpty(buildClinicDigest(clinic, [lic("late", "2027-06-01")], {}, today))).toBe(true);
  });

  it("escapes clinic and item names in the email", () => {
    const d = buildClinicDigest(clinic, [lic("x", "2026-12-12", "<script>x</script>")], {}, today);
    const html = renderDigestHtml(d, null);
    expect(html).not.toContain("<script>");
    expect(html).toContain("Clinic &#60;One&#62;");
  });
});
