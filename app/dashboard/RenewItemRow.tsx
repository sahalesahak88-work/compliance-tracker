"use client";

import { useState } from "react";
import type { License } from "@/lib/models";
import { formatDate } from "@/lib/dates";

const INPUT_CLASS =
  "bg-surface border border-line rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand";

interface Props {
  license: License;
  onRenewed: (updated: License) => void;
  onCancel: () => void;
}

// Inline "pick the new due date" row. Mounted fresh (keyed by license
// id) each time renewing starts, so the date and error start empty.
export default function RenewItemRow({ license, onRenewed, onCancel }: Props) {
  const [renewDate, setRenewDate] = useState("");
  const [renewSubmitting, setRenewSubmitting] = useState(false);
  const [renewError, setRenewError] = useState("");

  async function handleConfirmRenew() {
    setRenewError("");
    if (!renewDate) {
      setRenewError("Pick the new date.");
      return;
    }
    setRenewSubmitting(true);

    const res = await fetch(`/api/licenses/${license.id}/renew`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiryDate: renewDate }),
    });

    setRenewSubmitting(false);

    if (!res.ok) {
      const data = await res.json();
      setRenewError(data.error || "Something went wrong.");
      return;
    }

    const updated: License = await res.json();
    onRenewed(updated);
  }

  return (
    <div className="p-6 bg-paper flex items-center justify-between gap-4 flex-wrap">
      <div>
        <p className="text-[15px] font-medium text-ink">{license.name}</p>
        <p className="text-[13px] text-ink-faint mt-0.5">
          Currently due {formatDate(license.expiryDate)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="date"
          value={renewDate}
          onChange={(e) => setRenewDate(e.target.value)}
          className={INPUT_CLASS}
        />
        <button
          onClick={handleConfirmRenew}
          disabled={renewSubmitting}
          className="bg-brand text-white text-[13px] font-medium rounded-lg px-4 py-2 hover:bg-brand-dark transition disabled:opacity-50"
        >
          {renewSubmitting ? "Renewing…" : "Confirm renewal"}
        </button>
        <button
          onClick={onCancel}
          className="text-[13px] text-ink-soft hover:text-ink px-2"
        >
          Cancel
        </button>
      </div>
      {renewError && (
        <p className="w-full text-[13px] text-critical bg-critical-soft rounded-lg px-3 py-2">
          {renewError}
        </p>
      )}
    </div>
  );
}
