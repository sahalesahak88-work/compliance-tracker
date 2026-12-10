import { describe, expect, it } from "vitest";
import type { License } from "@/lib/models";
import { filterAndSortLicenses } from "@/app/dashboard/licenseFilters";

function license(partial: Partial<License> & { id: string }): License {
  return {
    name: partial.id,
    expiryDate: "2026-01-01",
    typeKey: "license_permit",
    number: null,
    ...partial,
  } as License;
}

const items = [
  license({ id: "b", name: "Beta", expiryDate: "2026-03-01", typeKey: "equipment", number: "EQ-9" }),
  license({ id: "a", name: "Alpha", expiryDate: "2026-05-01", number: "TL-123" }),
  license({ id: "c", name: "Gamma", expiryDate: "2026-01-15" }),
];

const ids = (list: License[]) => list.map((l) => l.id);

describe("filterAndSortLicenses", () => {
  it("sorts by due date, soonest first", () => {
    expect(ids(filterAndSortLicenses(items, { activeTab: "All", searchQuery: "", sortBy: "expiry" }))).toEqual([
      "c",
      "b",
      "a",
    ]);
  });

  it("sorts by name", () => {
    expect(ids(filterAndSortLicenses(items, { activeTab: "All", searchQuery: "", sortBy: "name" }))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("filters by type tab", () => {
    expect(
      ids(filterAndSortLicenses(items, { activeTab: "equipment", searchQuery: "", sortBy: "expiry" }))
    ).toEqual(["b"]);
  });

  it("searches name and number, case-insensitively", () => {
    expect(ids(filterAndSortLicenses(items, { activeTab: "All", searchQuery: " tl-1 ", sortBy: "name" }))).toEqual([
      "a",
    ]);
    expect(ids(filterAndSortLicenses(items, { activeTab: "All", searchQuery: "gAm", sortBy: "name" }))).toEqual([
      "c",
    ]);
  });

  it("does not mutate the input", () => {
    const copy = [...items];
    filterAndSortLicenses(items, { activeTab: "All", searchQuery: "", sortBy: "name" });
    expect(items).toEqual(copy);
  });
});
