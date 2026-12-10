// Pure filter/search/sort logic for the dashboard list, kept separate
// from React so it can be unit tested.

import type { License } from "@/lib/models";

export type CategoryFilter = "All" | string; // "All" or a typeKey
export type SortOption = "expiry" | "name" | "type";

export function filterAndSortLicenses(
  licenses: License[],
  { activeTab, searchQuery, sortBy }: { activeTab: CategoryFilter; searchQuery: string; sortBy: SortOption }
): License[] {
  let result = licenses;

  if (activeTab !== "All") {
    result = result.filter((l) => (l.typeKey || "license_permit") === activeTab);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    result = result.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.number || "").toLowerCase().includes(q)
    );
  }

  const sorted = [...result];
  if (sortBy === "expiry") {
    sorted.sort(
      (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
    );
  } else if (sortBy === "name") {
    sorted.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortBy === "type") {
    sorted.sort((a, b) =>
      (a.typeKey || "license_permit").localeCompare(b.typeKey || "license_permit")
    );
  }
  return sorted;
}
