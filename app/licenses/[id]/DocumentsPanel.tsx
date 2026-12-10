"use client";

import { useRef, useState } from "react";
import type { LicenseDocument } from "@/lib/models";
import { formatDate } from "@/lib/dates";

const KIND_LABELS: Record<string, string> = {
  license: "License / certificate",
  receipt: "Payment receipt",
  approval: "Approval letter",
  other: "Other",
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPanel({
  licenseId,
  initialDocuments,
  onChange,
  canDelete,
}: {
  licenseId: string;
  initialDocuments: LicenseDocument[];
  onChange?: () => void;
  canDelete: boolean;
}) {
  const [documents, setDocuments] = useState(initialDocuments);
  const [kind, setKind] = useState("license");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function reload() {
    const res = await fetch(`/api/licenses/${licenseId}/documents`);
    if (res.ok) setDocuments(await res.json());
    onChange?.();
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    try {
      const res = await fetch(`/api/licenses/${licenseId}/documents`, { method: "POST", body: form });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Upload failed.");
        return;
      }
      await reload();
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(docId: string) {
    setPendingDelete(null);
    const res = await fetch(`/api/licenses/${licenseId}/documents/${docId}`, { method: "DELETE" });
    if (!res.ok) {
      setError("Couldn't delete that file.");
      return;
    }
    await reload();
  }

  return (
    <section className="border-t border-line-strong pt-6 mt-10">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h2 className="text-[15px] font-semibold text-ink">Documents</h2>
        <div className="flex items-center gap-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            aria-label="Document type"
            className="bg-paper border border-line rounded-md px-2.5 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
          >
            {Object.entries(KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="bg-brand text-white text-[13px] font-medium rounded-md px-3.5 py-1.5 hover:bg-brand-dark transition disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "Upload file"}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={handleUpload}
            className="hidden"
          />
        </div>
      </div>

      {error && <p className="text-[13px] text-critical bg-critical-soft rounded-md px-3 py-2 mb-3">{error}</p>}

      {documents.length === 0 ? (
        <p className="text-[13px] text-ink-faint">
          No files yet. Upload the license PDF, payment receipts or approval letters (PDF, JPG, PNG, up to 10MB).
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {documents.map((doc) => {
            const href = `/api/licenses/${licenseId}/documents/${doc.id}`;
            return (
              <li key={doc.id} className="flex items-center gap-3 py-3">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint w-10 shrink-0">
                  {doc.mimeType === "application/pdf" ? "PDF" : "IMG"}
                </span>
                <div className="min-w-0 flex-1">
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener"
                    className="text-[14px] text-ink font-medium hover:underline truncate block"
                  >
                    {doc.fileName}
                  </a>
                  <p className="text-[12px] text-ink-faint">
                    {KIND_LABELS[doc.kind] ?? doc.kind} · {formatSize(doc.size)} ·{" "}
                    {formatDate(doc.createdAt)}
                    {doc.uploadedByName ? ` · ${doc.uploadedByName}` : ""}
                  </p>
                </div>
                <a
                  href={`${href}?download=1`}
                  className="text-[13px] text-ink-soft hover:text-ink px-2 py-1 rounded-md hover:bg-brand-soft"
                >
                  Download
                </a>
                {!canDelete ? null : pendingDelete === doc.id ? (
                  <span className="flex items-center gap-1">
                    <button
                      onClick={() => handleDelete(doc.id)}
                      className="text-[13px] text-white bg-critical rounded-md px-2.5 py-1"
                    >
                      Delete
                    </button>
                    <button
                      onClick={() => setPendingDelete(null)}
                      className="text-[13px] text-ink-soft px-2 py-1"
                    >
                      Keep
                    </button>
                  </span>
                ) : (
                  <button
                    onClick={() => setPendingDelete(doc.id)}
                    className="text-[13px] text-critical hover:bg-critical-soft px-2 py-1 rounded-md"
                  >
                    Remove
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
