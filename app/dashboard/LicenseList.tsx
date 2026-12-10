"use client";

import type { License, Category } from "@/lib/models";
import EditItemRow from "./EditItemRow";
import RenewItemRow from "./RenewItemRow";
import LicenseRow from "./LicenseRow";

interface Props {
  licenses: License[];
  visibleLicenses: License[];
  categories: Category[];
  latestFees: Record<string, string>;
  editingId: string | null;
  renewingId: string | null;
  onStartEdit: (license: License) => void;
  onCancelEdit: () => void;
  onSaved: (updated: License) => void;
  onStartRenew: (license: License) => void;
  onCancelRenew: () => void;
  onRenewed: (updated: License) => void;
  onChecklist: (license: License) => void;
  onView: (license: License) => void;
  // Omitted for users who can't delete (members); hides Delete.
  onDelete?: (id: string) => void;
}

export default function LicenseList({
  licenses,
  visibleLicenses,
  categories,
  latestFees,
  editingId,
  renewingId,
  onStartEdit,
  onCancelEdit,
  onSaved,
  onStartRenew,
  onCancelRenew,
  onRenewed,
  onChecklist,
  onView,
  onDelete,
}: Props) {
  if (visibleLicenses.length === 0) {
    return (
      <div className="bg-surface rounded-2xl border border-line p-14 text-center text-ink-faint text-[14px]">
        {licenses.length === 0
          ? "No items added yet. Click “Add item” to get started."
          : "No items match your search or filters."}
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-2xl border border-line divide-y divide-line overflow-hidden">
      {visibleLicenses.map((license) => {
        if (editingId === license.id) {
          return (
            <EditItemRow
              key={license.id}
              license={license}
              categories={categories}
              onSaved={onSaved}
              onCancel={onCancelEdit}
            />
          );
        }

        if (renewingId === license.id) {
          return (
            <RenewItemRow
              key={license.id}
              license={license}
              onRenewed={onRenewed}
              onCancel={onCancelRenew}
            />
          );
        }

        return (
          <LicenseRow
            key={license.id}
            license={license}
            categoryName={categories.find((c) => c.id === license.categoryId)?.name}
            latestFee={latestFees[license.id] ?? null}
            onRenew={() => onStartRenew(license)}
            onChecklist={() => onChecklist(license)}
            onView={() => onView(license)}
            onEdit={() => onStartEdit(license)}
            onDelete={onDelete ? () => onDelete(license.id) : undefined}
          />
        );
      })}
    </div>
  );
}
