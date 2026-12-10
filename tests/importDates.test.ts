import { describe, expect, it } from "vitest";
import { parseImportDate } from "@/lib/dates";

describe("parseImportDate", () => {
  it("keeps ISO dates and pads short parts", () => {
    expect(parseImportDate("2027-06-09")).toBe("2027-06-09");
    expect(parseImportDate(" 2027-6-9 ")).toBe("2027-06-09");
  });

  it("reads numeric dates day first, never US month/day", () => {
    expect(parseImportDate("09/06/2027")).toBe("2027-06-09");
    expect(parseImportDate("9/6/2027")).toBe("2027-06-09");
    expect(parseImportDate("09-06-2027")).toBe("2027-06-09");
    expect(parseImportDate("09.06.2027")).toBe("2027-06-09");
    expect(parseImportDate("31/12/2026")).toBe("2026-12-31");
    expect(parseImportDate("12/31/2026")).toBeNull();
  });

  it("reads month names", () => {
    expect(parseImportDate("09 Jun 2027")).toBe("2027-06-09");
    expect(parseImportDate("9 June 2027")).toBe("2027-06-09");
    expect(parseImportDate("9-Sep-2027")).toBe("2027-09-09");
    expect(parseImportDate("9 Sept 2027")).toBe("2027-09-09");
    expect(parseImportDate("01 dec 2026")).toBe("2026-12-01");
  });

  it("rejects impossible or unreadable dates", () => {
    expect(parseImportDate("31/02/2027")).toBeNull();
    expect(parseImportDate("29/02/2027")).toBeNull();
    expect(parseImportDate("29/02/2028")).toBe("2028-02-29");
    expect(parseImportDate("2027-13-01")).toBeNull();
    expect(parseImportDate("9 Ju 2027")).toBeNull();
    expect(parseImportDate("next year")).toBeNull();
    expect(parseImportDate("")).toBeNull();
    expect(parseImportDate(undefined)).toBeNull();
  });
});
