"use client";

import { useState } from "react";

// Clinic-wide opt-in for document scanning. See lib/scanning.ts.
export default function ScanningSection({
  initialEnabled,
  providerLabel,
  unavailableReason,
  canManage,
}: {
  initialEnabled: boolean;
  providerLabel: string | null;
  unavailableReason: string | null;
  canManage: boolean;
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    const next = !enabled;
    setSaving(true);
    setError("");
    const res = await fetch("/api/settings/scanning", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: next }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      const data = await res?.json().catch(() => null);
      setError(data?.error || "Couldn't save. Try again.");
      return;
    }
    setEnabled(next);
  }

  return (
    <section className="border-t border-line-strong pt-6">
      <h2 className="text-[15px] font-semibold text-ink mb-1">Document scanning</h2>
      <p className="text-[13px] text-ink-faint mb-5 max-w-[60ch]">
        &ldquo;Upload to auto-fill&rdquo; sends the file to an AI service to read the license name, number and
        dates. {providerLabel ? `Files go to ${providerLabel}.` : ""} Only upload license certificates, never
        Emirates ID, passport or patient records.{" "}
        <a href="/privacy" className="text-brand hover:underline">
          Privacy notice
        </a>
      </p>
      {unavailableReason ? (
        <p className="text-[13px] text-ink-soft">Not available: {unavailableReason}</p>
      ) : (
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={toggle}
            disabled={saving || !canManage}
            className="w-4 h-4 accent-[var(--color-brand)]"
          />
          <span className="text-[14px] text-ink">Allow document scanning for this clinic</span>
        </label>
      )}
      {!canManage && !unavailableReason && (
        <p className="text-[13px] text-ink-faint mt-3">Only owners and admins can change this.</p>
      )}
      {error && <p className="text-[13px] text-critical mt-3">{error}</p>}
    </section>
  );
}
