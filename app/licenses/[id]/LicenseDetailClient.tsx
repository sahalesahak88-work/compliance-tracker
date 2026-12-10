"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CpdEntry, License, LicenseHistoryEntry, LicenseDocument } from "@/lib/models";
import { getTypeDef, CATEGORY_TYPE_DOT } from "@/lib/categoryTypes";
import DocumentsPanel from "./DocumentsPanel";
import CpdPanel from "./CpdPanel";
import RenewalTracker, { type RenewalState } from "./RenewalTracker";
import { RENEWAL_STAGE_LABELS } from "@/lib/renewalStages";
import LicenseCapsule, { daysUntil, describeDays } from "@/components/LicenseCapsule";
import { describeLateStatus, getLateStatus, localToday } from "@/lib/penalties";

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// "90, 60" from the reminder flags the email job sets, longest lead first.
function remindersSent(license: License): string {
  const sent = ([90, 60, 30, 7] as const).filter(
    (d) => (license as unknown as Record<string, number>)[`reminded${d}`]
  );
  return sent.length === 0 ? "None yet" : `${sent.join(", ")} days before`;
}

const inputClass =
  "w-full bg-surface border border-line-strong rounded-md px-3 py-2 text-[14px] text-ink focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink";
const primaryButton =
  "bg-ink text-white text-[14px] font-medium rounded-md px-4 py-2 hover:bg-brand-dark transition disabled:opacity-50";
const secondaryButton =
  "border border-line-strong text-ink text-[14px] font-medium rounded-md px-4 py-2 hover:border-ink transition";

// Maps a raw field key from an update/renewal diff to a human label
// and a formatter, so the history timeline reads like "Expiry date
// changed from 12 Jan 2026 to 12 Jan 2027" instead of raw column
// names and ISO strings.
function fieldLabel(typeKey: string, key: string): string {
  if (key === "name") return getTypeDef(typeKey).itemNameLabel;
  if (key === "expiryDate") return getTypeDef(typeKey).dueDateLabel;
  if (key === "notes") return "Notes";
  if (key === "categoryId") return "Category";
  const typeField = getTypeDef(typeKey).fields.find((f) => f.key === key);
  return typeField?.label ?? key;
}

function formatValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return formatDate(value);
  }
  return String(value);
}

function historyLine(entry: LicenseHistoryEntry, typeKey: string): string {
  if (entry.action === "created") return "Item created.";
  if (entry.action === "document_added" || entry.action === "document_removed") {
    const doc = entry.changes ? JSON.parse(entry.changes).document : null;
    const name = entry.action === "document_added" ? doc?.to : doc?.from;
    return `${entry.action === "document_added" ? "File added" : "File removed"}: ${name ?? "document"}`;
  }
  if (entry.action === "cpd_added" || entry.action === "cpd_removed") {
    const cpd = entry.changes ? JSON.parse(entry.changes).cpd : null;
    const what = entry.action === "cpd_added" ? cpd?.to : cpd?.from;
    return `${entry.action === "cpd_added" ? "CPD logged" : "CPD removed"}: ${what ?? "activity"}`;
  }
  if (entry.action === "renewal") {
    const stage = entry.changes ? JSON.parse(entry.changes).stage : null;
    if (!stage?.from) return "Renewal started.";
    return `Renewal moved to ${RENEWAL_STAGE_LABELS[stage.to] ?? stage.to}.`;
  }
  const changes = entry.changes ? (JSON.parse(entry.changes) as Record<string, { from: unknown; to: unknown }>) : {};
  const parts = Object.entries(changes).map(
    ([key, { from, to }]) => `${fieldLabel(typeKey, key)} changed from ${formatValue(key, from)} to ${formatValue(key, to)}`
  );
  if (parts.length === 0) return entry.action === "renewed" ? "Renewed." : "Updated.";
  const prefix = entry.action === "renewed" ? "Renewed — " : "";
  return prefix + parts.join("; ");
}

export default function LicenseDetailClient({
  initialLicense,
  initialHistory,
  categoryName,
  initialDocuments,
  initialCpdEntries,
  initialRenewal,
  canDelete,
}: {
  initialLicense: License;
  initialHistory: LicenseHistoryEntry[];
  categoryName: string | null;
  initialDocuments: LicenseDocument[];
  initialCpdEntries: CpdEntry[];
  initialRenewal: RenewalState;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [license, setLicense] = useState(initialLicense);
  const [history, setHistory] = useState(initialHistory);

  const [isEditing, setIsEditing] = useState(false);
  const [isRenewing, setIsRenewing] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const typeKey = license.typeKey || "license_permit";
  const typeDef = getTypeDef(typeKey);
  const daysLeft = daysUntil(license.expiryDate);
  const latestFee =
    initialRenewal.open?.feeAmount || initialRenewal.past.find((r) => r.feeAmount)?.feeAmount || null;
  const late = getLateStatus(license, localToday(), latestFee);
  const urgent = daysLeft <= 30;

  const [editName, setEditName] = useState(license.name);
  const [editExpiryDate, setEditExpiryDate] = useState(license.expiryDate.slice(0, 10));
  const [editNotes, setEditNotes] = useState(license.notes ?? "");
  const [editFieldValues, setEditFieldValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const f of typeDef.fields) {
      initial[f.key] = (license as unknown as Record<string, string | null>)[f.key] ?? "";
    }
    return initial;
  });
  const [renewDate, setRenewDate] = useState("");

  async function refresh() {
    const res = await fetch(`/api/licenses/${license.id}`);
    if (!res.ok) return;
    const data = await res.json();
    setLicense(data.license);
    setHistory(data.history);
  }

  async function handleSaveEdit() {
    setError("");
    setSubmitting(true);
    const res = await fetch(`/api/licenses/${license.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: editName,
        expiryDate: editExpiryDate,
        notes: editNotes,
        ...editFieldValues,
      }),
    });
    setSubmitting(false);
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Something went wrong.");
      return;
    }
    setIsEditing(false);
    await refresh();
  }

  async function handleConfirmRenew() {
    if (!renewDate) return;
    setError("");
    setSubmitting(true);
    const res = await fetch(`/api/licenses/${license.id}/renew`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiryDate: renewDate }),
    });
    setSubmitting(false);
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Something went wrong.");
      return;
    }
    setIsRenewing(false);
    setRenewDate("");
    await refresh();
  }

  async function handleDelete() {
    setDeleting(true);
    const res = await fetch(`/api/licenses/${license.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setDeleting(false);
      setPendingDelete(false);
      setError(data.error || "Couldn't delete this item.");
      return;
    }
    router.push("/dashboard");
  }

  const facts: { label: string; value: string }[] = [
    ...typeDef.fields.map((f) => ({
      label: f.label,
      value: formatValue(f.key, (license as unknown as Record<string, unknown>)[f.key]),
    })),
    { label: typeDef.dueDateLabel, value: formatDate(license.expiryDate) },
    { label: "Reminders sent", value: remindersSent(license) },
  ];

  return (
    <div className="min-h-screen bg-paper">
      <nav className="max-w-3xl mx-auto px-6 pt-8">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-[13px] text-ink-faint hover:text-ink"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="w-3.5 h-3.5 rtl:-scale-x-100"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <path d="M10 3.5 5.5 8 10 12.5" />
          </svg>
          All licenses
        </Link>
      </nav>

      <main className="max-w-3xl mx-auto px-6 pt-6 pb-20">
        {/* Header: name, actions, and the capsule */}
        <header>
          <p className="inline-flex items-center gap-1.5 text-[13px] text-ink-faint mb-2">
            <span
              aria-hidden="true"
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: CATEGORY_TYPE_DOT[typeKey] }}
            />
            {typeDef.label}
            {categoryName ? ` · ${categoryName}` : ""}
          </p>
          <div className="flex items-start justify-between gap-x-6 gap-y-4 flex-wrap">
            <h1 className="text-[24px] font-semibold text-ink leading-tight tracking-[-0.015em] max-w-[30ch]">
              {license.name}
            </h1>
            {!isEditing && !isRenewing && (
              <div className="flex items-center gap-2">
                <button onClick={() => setIsRenewing(true)} className={primaryButton}>
                  Renew
                </button>
                <button onClick={() => setIsEditing(true)} className={secondaryButton}>
                  Edit
                </button>
              </div>
            )}
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-[auto_1fr] items-center gap-x-8 gap-y-4">
            <p className={urgent ? "text-critical" : "text-ink"}>
              <span className="font-numeral font-light text-[56px] leading-none tracking-[-0.02em]">
                {Math.abs(daysLeft)}
              </span>
              <span className="block text-[13px] mt-1">
                {daysLeft < 0 ? "days overdue" : daysLeft === 1 ? "day left" : "days left"}
              </span>
            </p>
            <div>
              <LicenseCapsule daysLeft={daysLeft} />
              <p className="sr-only">
                {describeDays(daysLeft)}, {typeDef.dueDateLabel.toLowerCase()} {formatDate(license.expiryDate)}
              </p>
            </div>
          </div>
          <p className={`text-[15px] mt-4 ${urgent ? "text-critical" : "text-ink-soft"}`} aria-hidden="true">
            {describeDays(daysLeft)}, {daysLeft < 0 ? "on" : "renew by"} {formatDate(license.expiryDate)}
          </p>
          {late?.rule && (
            <p className="text-[13.5px] mt-2 text-critical">
              {describeLateStatus(late)}.{" "}
              {late.estimatedFine === null && "Add the fee in the renewal tracker below to see an estimate. "}
              <a href={late.rule.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                {late.rule.authority} rule
              </a>
            </p>
          )}
        </header>

        {isRenewing && (
          <section className="border-t border-line-strong pt-6 mt-10" aria-labelledby="renew-heading">
            <h2 id="renew-heading" className="text-[15px] font-semibold text-ink mb-1">
              Renew
            </h2>
            <p className="text-[14px] text-ink-faint mb-4">
              Currently due {formatDate(license.expiryDate)}. Reminders restart from the new date.
            </p>
            <div className="flex items-end gap-2 flex-wrap">
              <div>
                <label htmlFor="renew-date" className="block text-[13px] font-medium text-ink-soft mb-1.5">
                  New {typeDef.dueDateLabel.toLowerCase()}
                </label>
                <input
                  id="renew-date"
                  type="date"
                  value={renewDate}
                  onChange={(e) => setRenewDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <button
                onClick={handleConfirmRenew}
                disabled={submitting || !renewDate}
                className={primaryButton}
              >
                {submitting ? "Renewing…" : "Confirm renewal"}
              </button>
              <button
                onClick={() => {
                  setIsRenewing(false);
                  setError("");
                }}
                className="text-[14px] text-ink-soft hover:text-ink px-3 py-2"
              >
                Cancel
              </button>
            </div>
            {error && (
              <p role="alert" className="text-[13px] text-critical border-s-2 border-critical ps-3 py-1 mt-4">
                {error}
              </p>
            )}
          </section>
        )}

        {isEditing ? (
          <section className="border-t border-line-strong pt-6 mt-10" aria-labelledby="edit-heading">
            <h2 id="edit-heading" className="text-[15px] font-semibold text-ink mb-4">
              Edit details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 mb-6">
              <div>
                <label htmlFor="edit-name" className="block text-[13px] font-medium text-ink-soft mb-1.5">
                  {typeDef.itemNameLabel}
                </label>
                <input
                  id="edit-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="edit-expiry" className="block text-[13px] font-medium text-ink-soft mb-1.5">
                  {typeDef.dueDateLabel}
                </label>
                <input
                  id="edit-expiry"
                  type="date"
                  value={editExpiryDate}
                  onChange={(e) => setEditExpiryDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              {typeDef.fields.map((f) => (
                <div key={f.key}>
                  <label htmlFor={`edit-${f.key}`} className="block text-[13px] font-medium text-ink-soft mb-1.5">
                    {f.label}
                    {f.required ? "" : <span className="text-ink-faint font-normal"> (optional)</span>}
                  </label>
                  {f.type === "select" ? (
                    <select
                      id={`edit-${f.key}`}
                      required={f.required}
                      value={editFieldValues[f.key] || (f.required ? f.options?.[0] : "") || ""}
                      onChange={(e) => setEditFieldValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className={inputClass}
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
                      id={`edit-${f.key}`}
                      type={f.type}
                      required={f.required}
                      value={editFieldValues[f.key] || ""}
                      onChange={(e) => setEditFieldValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className={inputClass}
                    />
                  )}
                </div>
              ))}
              <div className="sm:col-span-2">
                <label htmlFor="edit-notes" className="block text-[13px] font-medium text-ink-soft mb-1.5">
                  Notes
                </label>
                <input
                  id="edit-notes"
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            {error && (
              <p role="alert" className="text-[13px] text-critical border-s-2 border-critical ps-3 py-1 mb-4">
                {error}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button onClick={handleSaveEdit} disabled={submitting} className={primaryButton}>
                {submitting ? "Saving…" : "Save changes"}
              </button>
              <button
                onClick={() => {
                  setIsEditing(false);
                  setError("");
                }}
                className="text-[14px] text-ink-soft hover:text-ink px-3 py-2"
              >
                Cancel
              </button>
            </div>
          </section>
        ) : (
          <section className="border-t border-line-strong mt-10" aria-label="Details">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6">
              {facts.map((f) => (
                <div key={f.label} className="border-b border-line py-4">
                  <dt className="text-[13px] text-ink-faint">{f.label}</dt>
                  <dd className="text-[15px] text-ink mt-1">{f.value}</dd>
                </div>
              ))}
            </dl>
            {license.notes && (
              <div className="border-b border-line py-4">
                <h2 className="text-[13px] text-ink-faint">Notes</h2>
                <p className="text-[15px] text-ink mt-1 max-w-[70ch] whitespace-pre-line">{license.notes}</p>
              </div>
            )}
          </section>
        )}

        <RenewalTracker
          licenseId={license.id}
          expiryDate={license.expiryDate}
          dueDateLabel={typeDef.dueDateLabel}
          initialState={initialRenewal}
          onRenewed={refresh}
        />
        {typeKey === "staff_credential" && (
          <CpdPanel license={license} initialEntries={initialCpdEntries} onChange={refresh} />
        )}
        <DocumentsPanel licenseId={license.id} initialDocuments={initialDocuments} onChange={refresh} />

        <section className="border-t border-line-strong pt-6 mt-10" aria-labelledby="history-heading">
          <h2 id="history-heading" className="text-[15px] font-semibold text-ink mb-4">
            History
          </h2>
          {history.length === 0 ? (
            <p className="text-[14px] text-ink-faint">No history yet.</p>
          ) : (
            <ol>
              {history.map((entry) => (
                <li
                  key={entry.id}
                  className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-x-6 gap-y-0.5 py-3 border-b border-line"
                >
                  <p className="text-[13px] text-ink-faint">
                    {formatDate(entry.createdAt)}
                    {entry.userName ? ` · ${entry.userName}` : ""}
                  </p>
                  <p className="text-[14px] text-ink leading-snug max-w-[70ch]">{historyLine(entry, typeKey)}</p>
                </li>
              ))}
            </ol>
          )}
        </section>

        {!isEditing && !isRenewing && error && (
          <p role="alert" className="text-[13px] text-critical border-s-2 border-critical ps-3 py-1 mt-10">
            {error}
          </p>
        )}

        {canDelete && (
          <div className="mt-12">
            <button
              onClick={() => setPendingDelete(true)}
              className="text-[13px] text-critical underline underline-offset-4 decoration-critical/40 hover:decoration-critical"
            >
              Delete this item
            </button>
          </div>
        )}
      </main>

      {pendingDelete && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 px-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-heading"
            className="bg-surface rounded-md border border-line shadow-xl max-w-sm w-full p-6"
          >
            <h3 id="delete-heading" className="text-[15px] font-semibold text-ink mb-2">
              Delete this item?
            </h3>
            <p className="text-[14px] text-ink-faint mb-6">
              &quot;{license.name}&quot; will be permanently removed. This can&apos;t be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setPendingDelete(false)}
                className="text-[14px] text-ink-soft hover:text-ink px-3 py-2"
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="bg-critical text-white text-[14px] font-medium rounded-md px-4 py-2 hover:opacity-90 transition disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
