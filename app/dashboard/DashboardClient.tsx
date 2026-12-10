"use client";

import { useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import type { Clinic, License, Category } from "@/lib/models";
import { CATEGORY_TYPES as CATEGORY_TYPE_DEFS } from "@/lib/categoryTypes";
import NotificationBanner from "./NotificationBanner";
import CalendarView from "./CalendarView";
import ChecklistModal from "./ChecklistModal";
import Runway from "./Runway";
import DashboardHeader from "./DashboardHeader";
import DashboardToolbar from "./DashboardToolbar";
import AddItemForm, { useAddItemForm } from "./AddItemForm";
import LicenseList from "./LicenseList";
import DeleteConfirmDialog from "./DeleteConfirmDialog";
import ScanNoticeDialog from "./ScanNoticeDialog";
import Toasts, { useToasts } from "./Toasts";
import { parseCSVWithLines, fileLineForRow, buildImportPayload, downloadCSVTemplate } from "./csvImport";
import { filterAndSortLicenses, type CategoryFilter, type SortOption } from "./licenseFilters";
import { formatDate } from "@/lib/dates";

interface Props {
  clinic: Omit<Clinic, "password">;
  initialLicenses: License[];
  // Latest renewal fee per license id, for late-fine estimates.
  latestFees: Record<string, string>;
  enabledTypeKeys: string[];
  initialCategories: Category[];
  canDelete: boolean;
  scanning: { available: boolean; providerLabel: string | null; reason: string | null };
}

export default function DashboardClient({
  clinic,
  initialLicenses,
  latestFees,
  enabledTypeKeys,
  initialCategories,
  canDelete,
  scanning,
}: Props) {
  const [showScanNotice, setShowScanNotice] = useState(false);
  const router = useRouter();
  const [licenses, setLicenses] = useState<License[]>(initialLicenses);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [activeTab, setActiveTab] = useState<CategoryFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("expiry");
  const { toasts, showToast } = useToasts();

  // Types this clinic can create items under. Falls back to
  // License/Permit if a clinic somehow has none enabled.
  const availableTypeKeys = enabledTypeKeys.length > 0 ? enabledTypeKeys : ["license_permit"];
  const availableTypeDefs = CATEGORY_TYPE_DEFS.filter((t) => availableTypeKeys.includes(t.key));

  const addForm = useAddItemForm({
    availableTypeKeys,
    categories,
    setCategories,
    showToast,
    onAdded: (newLicense) => setLicenses((prev) => [...prev, newLicense]),
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [importing, setImporting] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const [view, setView] = useState<"list" | "calendar">("list");
  const [checklistLicense, setChecklistLicense] = useState<License | null>(null);

  async function handleCSVUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    try {
      const text = await file.text();
      const { rows, lineNumbers } = parseCSVWithLines(text);

      if (rows.length === 0) {
        showToast("That file doesn't look like a valid CSV.", "error");
        return;
      }

      const payload = buildImportPayload(rows);

      const res = await fetch("/api/licenses/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ licenses: payload }),
      });

      const data = await res.json();

      if (!res.ok) {
        showToast(data.error || "Import failed.", "error");
        return;
      }

      if (data.created.length > 0) {
        setLicenses((prev) => [...prev, ...data.created]);
      }

      if (data.errors.length > 0) {
        // Server rows count data rows from 1; map back to the actual file
        // line (header and blank lines included) so it matches the file.
        const details = (data.errors as { row: number; reason: string }[])
          .slice(0, 3)
          .map((err) => `Line ${fileLineForRow(lineNumbers, err.row)}: ${err.reason}`)
          .join(" ");
        const more = data.errors.length > 3 ? ` (+${data.errors.length - 3} more)` : "";
        showToast(
          `Imported ${data.created.length} items, skipped ${data.errors.length}. ${details}${more}`,
          data.created.length > 0 ? "info" : "error"
        );
      } else {
        showToast(`Imported ${data.created.length} items.`, "success");
      }
    } catch {
      showToast("Couldn't read that file. Make sure it's a CSV.", "error");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  }

  async function handleLogout() {
    await fetch("/api/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function handleSaved(updated: License) {
    setLicenses((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setEditingId(null);
    showToast("Changes saved.", "success");
  }

  function handleRenewed(updated: License) {
    setLicenses((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setRenewingId(null);
    showToast(`Renewed until ${formatDate(updated.expiryDate)}.`, "success");
  }

  async function confirmDelete() {
    if (!pendingDeleteId) return;
    const license = licenses.find((l) => l.id === pendingDeleteId);
    setDeleting(true);
    const res = await fetch(`/api/licenses/${pendingDeleteId}`, { method: "DELETE" });
    setDeleting(false);
    setPendingDeleteId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || "Couldn't delete this item.", "error");
      return;
    }
    setLicenses((prev) => prev.filter((l) => l.id !== pendingDeleteId));
    showToast(license ? `"${license.name}" deleted.` : "Item deleted.", "info");
  }

  const licenseBeingDeleted = licenses.find((l) => l.id === pendingDeleteId);

  const visibleLicenses = useMemo(
    () => filterAndSortLicenses(licenses, { activeTab, searchQuery, sortBy }),
    [licenses, activeTab, searchQuery, sortBy]
  );

  return (
    <div className="min-h-screen bg-paper">
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={addForm.handleFileUpload}
        className="hidden"
      />
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleCSVUpload}
        className="hidden"
      />

      {showScanNotice && (
        <ScanNoticeDialog
          scanning={scanning}
          onCancel={() => setShowScanNotice(false)}
          onContinue={() => {
            setShowScanNotice(false);
            uploadInputRef.current?.click();
          }}
        />
      )}

      <DashboardHeader clinic={clinic} onLogout={handleLogout} />

      <main className="max-w-5xl mx-auto px-6 py-10 sm:py-14">
        <NotificationBanner licenses={licenses} />

        <Runway items={licenses} />

        <DashboardToolbar
          availableTypeKeys={availableTypeKeys}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          sortBy={sortBy}
          onSortChange={setSortBy}
          view={view}
          onViewChange={setView}
          licenses={licenses}
          clinicName={clinic.name}
          importing={importing}
          onDownloadTemplate={() => downloadCSVTemplate(availableTypeDefs)}
          onImportClick={() => csvInputRef.current?.click()}
          onUploadClick={() => setShowScanNotice(true)}
          showForm={addForm.showForm}
          onToggleForm={() => addForm.setShowForm((s) => !s)}
        />

        {addForm.extracting && (
          <p className="text-[13px] text-ink-faint mb-4">Reading document…</p>
        )}

        {addForm.showForm && <AddItemForm form={addForm} availableTypeDefs={availableTypeDefs} />}

        {view === "calendar" ? (
          <CalendarView licenses={visibleLicenses} />
        ) : (
          <LicenseList
            licenses={licenses}
            visibleLicenses={visibleLicenses}
            categories={categories}
            latestFees={latestFees}
            editingId={editingId}
            renewingId={renewingId}
            onStartEdit={(license) => setEditingId(license.id)}
            onCancelEdit={() => setEditingId(null)}
            onSaved={handleSaved}
            onStartRenew={(license) => setRenewingId(license.id)}
            onCancelRenew={() => setRenewingId(null)}
            onRenewed={handleRenewed}
            onChecklist={setChecklistLicense}
            onView={(license) => router.push(`/licenses/${license.id}`)}
            onDelete={canDelete ? setPendingDeleteId : undefined}
          />
        )}
      </main>

      {pendingDeleteId && (
        <DeleteConfirmDialog
          license={licenseBeingDeleted}
          deleting={deleting}
          onCancel={() => setPendingDeleteId(null)}
          onConfirm={confirmDelete}
        />
      )}

      {checklistLicense && (
        <ChecklistModal
          licenseId={checklistLicense.id}
          licenseName={checklistLicense.name}
          typeKey={checklistLicense.typeKey || "license_permit"}
          onClose={() => setChecklistLicense(null)}
        />
      )}

      <Toasts toasts={toasts} />
    </div>
  );
}
