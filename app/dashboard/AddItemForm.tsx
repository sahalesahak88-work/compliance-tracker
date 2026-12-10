"use client";

import { useState } from "react";
import type { License, Category } from "@/lib/models";
import { getTypeDef, type CategoryType as CategoryTypeDef } from "@/lib/categoryTypes";
import type { ShowToast } from "./Toasts";

const INPUT_CLASS =
  "w-full bg-paper border border-line rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition";

interface UseAddItemFormOptions {
  availableTypeKeys: string[];
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  showToast: ShowToast;
  onAdded: (license: License) => void;
}

// All state for the "Add item" form, including document auto-fill
// (upload a license, Gemini extracts the fields) and inline category
// creation. Lives in a hook because the dashboard toolbar opens the
// form and the hidden upload input feeds it.
export function useAddItemForm({
  availableTypeKeys,
  categories,
  setCategories,
  showToast,
  onAdded,
}: UseAddItemFormOptions) {
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");

  const [typeKey, setTypeKey] = useState<string>(availableTypeKeys[0]);
  const [name, setName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [categoryId, setCategoryId] = useState<string>("");
  const [newCategoryMode, setNewCategoryMode] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");
  const [justAutoFilled, setJustAutoFilled] = useState(false);
  // The scanned document is kept so it can be attached to the item
  // once it's saved (see attachScannedFile).
  const [scannedFile, setScannedFile] = useState<File | null>(null);

  const activeTypeDef = getTypeDef(typeKey);
  const categoriesForType = categories.filter((c) => c.typeKey === typeKey);

  function setField(key: string, value: string) {
    setFieldValues((prev) => ({ ...prev, [key]: value }));
  }

  function resetAddForm() {
    setName("");
    setExpiryDate("");
    setNotes("");
    setFieldValues({});
    setCategoryId("");
    setNewCategoryMode(false);
    setNewCategoryName("");
    setScannedFile(null);
  }

  function handleTypeChange(key: string) {
    setTypeKey(key);
    setFieldValues({});
    setCategoryId("");
    setNewCategoryMode(false);
    setNewCategoryName("");
  }

  async function handleCreateCategory() {
    if (!newCategoryName.trim()) return;
    setCreatingCategory(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ typeKey, name: newCategoryName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Couldn't create category.", "error");
        return;
      }
      setCategories((prev) => [...prev, data]);
      setCategoryId(data.id);
      setNewCategoryMode(false);
      setNewCategoryName("");
    } finally {
      setCreatingCategory(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Document auto-extraction is License/Permit-shaped (Gemini pulls
    // license name/number/expiry), so switch the form to that type.
    setTypeKey("license_permit");
    setFieldValues({});
    setCategoryId("");

    setExtracting(true);
    setExtractError("");
    setJustAutoFilled(false);
    setShowForm(true);
    setScannedFile(file);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/extract-license", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setExtractError(data.error || "Couldn't read this document.");
        return;
      }

      if (data.name) setName(data.name);
      if (data.number) setField("number", data.number);
      if (data.authority) setField("authority", data.authority);
      if (data.expiryDate) setExpiryDate(data.expiryDate);
      setJustAutoFilled(true);
    } catch {
      setExtractError("Couldn't read this document. Try again or enter details manually.");
    } finally {
      setExtracting(false);
      e.target.value = "";
    }
  }

  async function handleAddLicense(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    const body: Record<string, string> = {
      name,
      expiryDate,
      notes,
      typeKey,
      categoryId,
    };
    for (const f of activeTypeDef.fields) {
      body[f.key] = fieldValues[f.key] || (f.required && f.type === "select" ? f.options?.[0] ?? "" : "");
    }

    const res = await fetch("/api/licenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    setSubmitting(false);

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Something went wrong.");
      return;
    }

    const newLicense: License = await res.json();
    onAdded(newLicense);
    const fileToAttach = scannedFile;
    resetAddForm();
    setShowForm(false);
    showToast(`"${newLicense.name}" added.`, "success");
    if (fileToAttach) await attachScannedFile(newLicense, fileToAttach);
  }

  async function attachScannedFile(license: License, file: File) {
    const form = new FormData();
    form.append("file", file);
    form.append("kind", "license");
    try {
      const res = await fetch(`/api/licenses/${license.id}/documents`, { method: "POST", body: form });
      if (!res.ok) throw new Error();
      showToast(`Saved ${file.name} to "${license.name}".`, "success");
    } catch {
      showToast(`Couldn't save ${file.name}. Upload it from the item's page.`, "error");
    }
  }

  return {
    showForm,
    setShowForm,
    error,
    typeKey,
    name,
    setName,
    expiryDate,
    setExpiryDate,
    notes,
    setNotes,
    fieldValues,
    setField,
    categoryId,
    setCategoryId,
    newCategoryMode,
    setNewCategoryMode,
    newCategoryName,
    setNewCategoryName,
    creatingCategory,
    submitting,
    extracting,
    extractError,
    justAutoFilled,
    scannedFile,
    setScannedFile,
    activeTypeDef,
    categoriesForType,
    handleTypeChange,
    handleCreateCategory,
    handleFileUpload,
    handleAddLicense,
  };
}

export type AddItemFormState = ReturnType<typeof useAddItemForm>;

interface Props {
  form: AddItemFormState;
  availableTypeDefs: CategoryTypeDef[];
}

export default function AddItemForm({ form, availableTypeDefs }: Props) {
  const { activeTypeDef } = form;

  return (
    <form
      onSubmit={form.handleAddLicense}
      className="bg-surface rounded-2xl border border-line p-6 mb-6 space-y-4"
    >
      {form.justAutoFilled && (
        <p className="text-[13px] text-good bg-good-soft rounded-lg px-3 py-2">
          Filled in from your document — please double-check before saving.
        </p>
      )}
      {form.scannedFile && (
        <p className="text-[13px] text-ink-faint">
          {form.scannedFile.name} will be saved to this item&apos;s documents.{" "}
          <button type="button" onClick={() => form.setScannedFile(null)} className="underline hover:text-ink">
            Don&apos;t attach
          </button>
        </p>
      )}
      {form.extractError && (
        <p className="text-[13px] text-warning bg-warning-soft rounded-lg px-3 py-2">
          {form.extractError}
        </p>
      )}

      {availableTypeDefs.length > 1 && (
        <div>
          <label className="block text-[12.5px] font-medium text-ink-soft mb-1.5">
            What kind of item is this?
          </label>
          <select
            value={form.typeKey}
            onChange={(e) => form.handleTypeChange(e.target.value)}
            className={INPUT_CLASS}
          >
            {availableTypeDefs.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-[12.5px] font-medium text-ink-soft mb-1.5">
            {activeTypeDef.itemNameLabel}
          </label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => form.setName(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className="block text-[12.5px] font-medium text-ink-soft mb-1.5">
            Category
          </label>
          {form.newCategoryMode ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                value={form.newCategoryName}
                onChange={(e) => form.setNewCategoryName(e.target.value)}
                placeholder={`e.g. Lab Equipment`}
                className={INPUT_CLASS}
              />
              <button
                type="button"
                onClick={form.handleCreateCategory}
                disabled={form.creatingCategory || !form.newCategoryName.trim()}
                className="shrink-0 bg-brand text-white text-[13px] font-medium rounded-lg px-3 py-2 hover:bg-brand-dark transition disabled:opacity-50"
              >
                {form.creatingCategory ? "…" : "Add"}
              </button>
              <button
                type="button"
                onClick={() => form.setNewCategoryMode(false)}
                className="shrink-0 text-[13px] text-ink-soft hover:text-ink px-1"
              >
                Cancel
              </button>
            </div>
          ) : (
            <select
              value={form.categoryId}
              onChange={(e) => {
                if (e.target.value === "__new__") {
                  form.setNewCategoryMode(true);
                } else {
                  form.setCategoryId(e.target.value);
                }
              }}
              className={INPUT_CLASS}
            >
              <option value="">Uncategorized</option>
              {form.categoriesForType.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__new__">+ New category…</option>
            </select>
          )}
        </div>

        {activeTypeDef.fields.map((f) => (
          <div key={f.key}>
            <label className="block text-[12.5px] font-medium text-ink-soft mb-1.5">
              {f.label}
              {f.required && <span className="text-critical ml-0.5">*</span>}
            </label>
            {f.type === "select" ? (
              <select
                required={f.required}
                aria-label={f.label}
                value={form.fieldValues[f.key] || (f.required ? f.options?.[0] : "") || ""}
                onChange={(e) => form.setField(f.key, e.target.value)}
                className={INPUT_CLASS}
              >
                {!f.required && <option value="">—</option>}
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type}
                required={f.required}
                value={form.fieldValues[f.key] || ""}
                onChange={(e) => form.setField(f.key, e.target.value)}
                placeholder={f.placeholder}
                className={INPUT_CLASS}
              />
            )}
          </div>
        ))}

        <div>
          <label className="block text-[12.5px] font-medium text-ink-soft mb-1.5">
            {activeTypeDef.dueDateLabel}
          </label>
          <input
            type="date"
            required
            value={form.expiryDate}
            onChange={(e) => form.setExpiryDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[12.5px] font-medium text-ink-soft mb-1.5">
            Notes (optional)
          </label>
          <input
            type="text"
            value={form.notes}
            onChange={(e) => form.setNotes(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      {form.error && (
        <p className="text-[13px] text-critical bg-critical-soft rounded-lg px-3 py-2">
          {form.error}
        </p>
      )}

      <button
        type="submit"
        disabled={form.submitting}
        className="bg-brand text-white text-[13px] font-medium rounded-lg px-4 py-2.5 hover:bg-brand-dark transition disabled:opacity-50"
      >
        {form.submitting ? "Adding…" : "Add item"}
      </button>
    </form>
  );
}
