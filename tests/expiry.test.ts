import { describe, expect, it } from "vitest";
import { daysUntil, getExpiryStatus } from "@/lib/expiry";

// Fixed "now" so results never depend on the day the tests run.
const NOW = new Date("2026-06-15T12:00:00Z");

function isoDaysFromNow(days: number): string {
  return new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

describe("daysUntil", () => {
  it("counts whole days ahead", () => {
    expect(daysUntil(isoDaysFromNow(10), NOW)).toBe(10);
  });

  it("rounds a partial day up", () => {
    expect(daysUntil("2026-06-16T00:00:00Z", NOW)).toBe(1);
  });

  it("is zero at the exact expiry moment", () => {
    expect(daysUntil(NOW.toISOString(), NOW)).toBe(0);
  });

  it("is negative once the date has passed", () => {
    expect(daysUntil(isoDaysFromNow(-3), NOW)).toBe(-3);
  });

  it("treats a bare YYYY-MM-DD date as midnight UTC", () => {
    expect(daysUntil("2026-06-20", NOW)).toBe(5);
  });
});

describe("getExpiryStatus", () => {
  it("marks past dates as Expired and critical", () => {
    expect(getExpiryStatus(isoDaysFromNow(-1), NOW)).toEqual({
      label: "Expired",
      daysLeft: -1,
      risk: "critical",
    });
  });

  it("is critical on the expiry day itself", () => {
    expect(getExpiryStatus(NOW.toISOString(), NOW)).toMatchObject({
      label: "0 days left",
      risk: "critical",
    });
  });

  it.each([
    [1, "critical"],
    [30, "critical"],
    [31, "warning"],
    [90, "warning"],
    [91, "good"],
    [365, "good"],
  ] as const)("%i days left is %s", (days, risk) => {
    expect(getExpiryStatus(isoDaysFromNow(days), NOW)).toEqual({
      label: `${days} days left`,
      daysLeft: days,
      risk,
    });
  });

  it("uses the current time by default", () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    expect(getExpiryStatus(tomorrow).daysLeft).toBe(1);
  });
});
