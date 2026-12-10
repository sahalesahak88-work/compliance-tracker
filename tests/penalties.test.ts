import { describe, expect, it } from "vitest";
import { addMonths, describeLateStatus, getLateStatus, parseFee } from "@/lib/penalties";

describe("parseFee", () => {
  it("reads amounts typed in different ways", () => {
    expect(parseFee("AED 5,000")).toBe(5000);
    expect(parseFee("1500.50 dirhams")).toBe(1500.5);
    expect(parseFee("tbc")).toBeNull();
    expect(parseFee(null)).toBeNull();
  });
});

describe("addMonths", () => {
  it("clamps to the end of shorter months", () => {
    expect(addMonths("2026-08-31", 6)).toBe("2027-02-28");
    expect(addMonths("2026-12-01", 6)).toBe("2027-06-01");
  });
});

describe("getLateStatus", () => {
  it("is null until the day after expiry", () => {
    expect(getLateStatus({ authority: "MOHAP", expiryDate: "2026-12-10" }, "2026-12-10")).toBeNull();
    expect(getLateStatus({ authority: "MOHAP", expiryDate: "2026-12-10" }, "2026-12-01")).toBeNull();
  });

  it("applies MOHAP's 25% per 30 days, capped at 6 periods", () => {
    const lic = { authority: "MOHAP", expiryDate: "2026-12-01" };
    expect(getLateStatus(lic, "2026-12-02", "4000")?.estimatedFine).toBe(1000);
    expect(getLateStatus(lic, "2027-01-01", "4000")?.estimatedFine).toBe(2000);
    const later = getLateStatus(lic, "2027-09-01", "4000")!;
    expect(later.estimatedFine).toBe(6000);
    expect(later.cancellationDate).toBe("2027-06-01");
    expect(later.cancelled).toBe(true);
    expect(describeLateStatus(later)).toBe("Est. MOHAP fine AED 6,000 · cancelled on 01 Jun 2027");
  });

  it("explains the MOHAP rule when no fee is known", () => {
    const s = getLateStatus({ authority: "MOHAP", expiryDate: "2026-12-01" }, "2026-12-10")!;
    expect(s.estimatedFine).toBeNull();
    expect(describeLateStatus(s)).toBe(
      "MOHAP fines 25% of fee per 30 days · cancelled on 01 Jun 2027 if not renewed"
    );
  });

  it("uses a generic overdue count for other authorities", () => {
    const s = getLateStatus({ authority: "DHA", expiryDate: "2026-12-01" }, "2026-12-31", "AED 9,000")!;
    expect(s.estimatedFine).toBeNull();
    expect(s.cancellationDate).toBeNull();
    expect(s.followUpsDue).toBe(1);
    expect(describeLateStatus(s)).toBe("30 days overdue");
  });
});
