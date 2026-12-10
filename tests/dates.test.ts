import { describe, expect, it } from "vitest";
import { formatDate, formatMonthYear, formatToday } from "@/lib/dates";
import { formatEmailDate } from "@/lib/email";

describe("formatDate", () => {
  it("shows calendar dates as dd MMM yyyy with no time zone shift", () => {
    expect(formatDate("2027-06-09")).toBe("09 Jun 2027");
    expect(formatDate("2026-09-01")).toBe("01 Sep 2026");
    expect(formatDate("2026-12-31")).toBe("31 Dec 2026");
  });

  it("shows SQLite UTC timestamps as the day in Dubai", () => {
    // 21:30 UTC is 01:30 next day in Dubai (UTC+4).
    expect(formatDate("2026-03-04 21:30:00")).toBe("05 Mar 2026");
    expect(formatDate("2026-03-04 10:00:00")).toBe("04 Mar 2026");
  });

  it("handles ISO instants and Date objects in Dubai time", () => {
    expect(formatDate("2026-03-04T20:00:00.000Z")).toBe("05 Mar 2026");
    expect(formatDate(new Date("2026-03-04T19:59:00Z"))).toBe("04 Mar 2026");
    expect(formatToday(new Date("2026-12-10T21:00:00Z"))).toBe("11 Dec 2026");
  });

  it("returns empty for missing values and passes through junk", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate("")).toBe("");
    expect(formatDate("not a date")).toBe("not a date");
  });

  it("is used by emails and month headings", () => {
    expect(formatEmailDate("2026-12-05")).toBe("05 Dec 2026");
    expect(formatMonthYear(2026, 8)).toBe("September 2026");
  });
});

describe("isoDateParts", () => {
  it("reads ISO dates directly and falls back for older formats", async () => {
    const { isoDateParts } = await import("@/lib/dates");
    expect(isoDateParts("2027-06-09")).toEqual([2027, 6, 9]);
    expect(isoDateParts("06/09/2027")).toEqual([2027, 6, 9]);
  });
});

describe("legacy calendar dates", () => {
  it("formats non-ISO date-only values as calendar days", () => {
    expect(formatDate("06/09/2027")).toBe("09 Jun 2027");
  });
});

describe("edge values", () => {
  it("keeps zoned text dates on their written day and rejects junk ISO", () => {
    expect(formatDate("09 Jun 2027 GMT")).toBe("09 Jun 2027");
    expect(formatDate("2027-06-09x")).toBe("2027-06-09x");
  });
});
