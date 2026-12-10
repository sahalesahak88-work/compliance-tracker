import { describe, expect, it } from "vitest";
import { defaultEmirateFor, getStarterLicenses } from "@/lib/starterLicenses";
import { AUTHORITY_VALUES, normalizeAuthority } from "@/lib/authorities";
import { getScanningConfig, isScanningAvailable } from "@/lib/scanning";

describe("starter licenses", () => {
  it("includes MOHAP renewal prerequisites", () => {
    const keys = getStarterLicenses("MOHAP", "Sharjah").map((i) => i.key);
    expect(keys).toEqual(
      expect.arrayContaining(["facility", "trade", "civil_defence", "medical_waste", "radiation", "price_list", "riayati", "tatmeen"])
    );
  });

  it("uses DET and Ejari in Dubai", () => {
    const items = getStarterLicenses("DHA", "Dubai");
    expect(items.find((i) => i.key === "trade")?.authority).toBe("DET");
    expect(items.find((i) => i.key === "tenancy")?.authority).toBe("RERA");
    expect(items.some((i) => i.key === "riayati")).toBe(false);
  });

  it("uses ADDED in Abu Dhabi", () => {
    expect(defaultEmirateFor("DOH")).toBe("Abu Dhabi");
    const items = getStarterLicenses("DOH", "Abu Dhabi");
    expect(items.find((i) => i.key === "trade")?.authority).toBe("ADDED");
  });

  it("only uses known authority values", () => {
    for (const reg of ["DHA", "DHCR", "DOH", "MOHAP"]) {
      for (const item of getStarterLicenses(reg, defaultEmirateFor(reg))) {
        expect(AUTHORITY_VALUES).toContain(item.authority);
      }
    }
  });
});

describe("authorities", () => {
  it("renames MOH to MOHAP", () => {
    expect(normalizeAuthority("MOH")).toBe("MOHAP");
    expect(normalizeAuthority("civil defence")).toBe("Civil Defence");
    expect(normalizeAuthority("nonsense")).toBeNull();
  });
});

describe("document scanning config", () => {
  it("is off unless provider, key and paid tier are all set", () => {
    expect(getScanningConfig({} as unknown as NodeJS.ProcessEnv).provider).toBeNull();
    expect(getScanningConfig({ SCAN_PROVIDER: "gemini", GEMINI_API_KEY: "k" } as unknown as NodeJS.ProcessEnv).provider).toBeNull();
    const env = { SCAN_PROVIDER: "gemini", GEMINI_API_KEY: "k", GEMINI_PAID_TIER: "true" } as unknown as NodeJS.ProcessEnv;
    expect(getScanningConfig(env).provider).toBe("gemini");
    expect(isScanningAvailable({ documentScanning: 0 }, env)).toBe(false);
    expect(isScanningAvailable({ documentScanning: 1 }, env)).toBe(true);
  });
});
