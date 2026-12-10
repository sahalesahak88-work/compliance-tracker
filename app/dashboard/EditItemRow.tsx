"use client";

import { useState } from "react";
import type { License, Category } from "@/lib/models";
import { getTypeDef } from "@/lib/categoryTypes";

const INPUT_CLASS =
  "bg-surface border border-line rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand";

interface Props {
  license: License;
  categories: Category[];
  onSaved: (updated: License) => void;
  onCancel: () => void;
}

function initialFieldValues(license: License): Record<string, string> {
  const def = getTypeDef(license.typeKey);
  const values: Record<string, string> = {};
  for (const f of def.fields) {
    const v = (license as unknown as Record<string, string | null>)[f.key];
    values[f.key] = v || "";
  }
  return values;
}

// Inline edit form that replaces a row in the list. Mounted fresh
// (keyed by license id) each time editing starts, so its state is
// seeded from the license on mount.
export default function EditItemRow({ license, categories, onSaved, onCancel }: Props) {
  const [editName, setEditName] = useState(license.name);
  const [editExpiryDate, setEditExpiryDate] = useState(license.expiryDate.slice(0, 10));
  const [editNotes, setEditNotes] = useState(license.notes || "");
  const [editFieldValues, setEditFieldValues] = useState<Record<string, string>>(() =>
    initialFieldValues(license)
  );
  const [editCategoryId, setEditCategoryId] = useState<string>(license.categoryId || "");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState("");

  const itemTypeKey = license.typeKey || "license_permit";
  const editTypeDef = getTypeDef(itemTypeKey);
  const editCategoriesForType = categories.filter((c) => c.typeKey === itemTypeKey);

  async function handleSaveEdit() {
    setEditError("");
    if (!editName || !editExpiryDate) {
      setEditError("Name and date are required.");
      return;
    }
    setEditSubmitting(true);

    const def = getTypeDef(license.typeKey);
    const body: Record<string, string> = {
      name: editName,
      expiryDate: editExpiryDate,
      notes: editNotes,
      categoryId: editCategoryId,
    };
    for (const f of def.fields) {
      body[f.key] = editFieldValues[f.key] || (f.required && f.type === "select" ? f.options?.[0] ?? "" : "");
    }

    const res = await fetch(`/api/licenses/${license.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    setEditSubmitting(false);

    if (!res.ok) {
      const data = await res.json();
      setEditError(data.error || "Something went wrong.");
      return;
    }

    const updated: License = await res.json();
    onSaved(updated);
  }

  return (
    <div className="p-6 bg-paper">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <input
          type="text"
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          placeholder={editTypeDef.itemNameLabel}
          className={INPUT_CLASS}
        />
        <select
          value={editCategoryId}
          onChange={(e) => setEditCategoryId(e.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">Uncategorized</option>
          {editCategoriesForType.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {editTypeDef.fields.map((f) =>
          f.type === "select" ? (
            <select
              key={f.key}
              required={f.required}
              aria-label={f.label}
              value={editFieldValues[f.key] || (f.required ? f.options?.[0] : "") || ""}
              onChange={(e) =>
                setEditFieldValues((prev) => ({ ...prev, [f.key]: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              {!f.required && <option value="">{f.label}: —</option>}
              {f.options?.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : (
            <input
              key={f.key}
              type={f.type}
              required={f.required}
              value={editFieldValues[f.key] || ""}
              onChange={(e) =>
                setEditFieldValues((prev) => ({ ...prev, [f.key]: e.target.value }))
              }
              placeholder={f.required ? `${f.label} (required)` : f.label}
              className={INPUT_CLASS}
            />
          )
        )}
        <input
          type="date"
          value={editExpiryDate}
          onChange={(e) => setEditExpiryDate(e.target.value)}
          className={INPUT_CLASS}
        />
        <input
          type="text"
          value={editNotes}
          onChange={(e) => setEditNotes(e.target.value)}
          placeholder="Notes"
          className={`sm:col-span-2 ${INPUT_CLASS}`}
        />
      </div>
      {editError && (
        <p className="text-[13px] text-critical bg-critical-soft rounded-lg px-3 py-2 mb-4">
          {editError}
        </p>
      )}
      <div className="flex items-center gap-2">
        <button
          onClick={handleSaveEdit}
          disabled={editSubmitting}
          className="bg-brand text-white text-[13px] font-medium rounded-lg px-4 py-2 hover:bg-brand-dark transition disabled:opacity-50"
        >
          {editSubmitting ? "Saving…" : "Save"}
        </button>
        <button
          onClick={onCancel}
          className="text-[13px] text-ink-soft hover:text-ink px-4 py-2"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
