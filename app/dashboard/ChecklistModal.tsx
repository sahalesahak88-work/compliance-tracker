"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getChecklistFor } from "@/lib/renewalChecklists";
import { getTypeDef } from "@/lib/categoryTypes";

// Ticks are saved to the item's renewal record (see
// /api/licenses/[id]/renewal), so progress is shared with the team
// and shows on the item's page. Ticking the first box starts a
// renewal if none is open.
export default function ChecklistModal({
  licenseId,
  licenseName,
  typeKey,
  onClose,
}: {
  licenseId: string;
  licenseName: string;
  typeKey: string;
  onClose: () => void;
}) {
  const items = getChecklistFor(typeKey);
  const typeLabel = getTypeDef(typeKey).label;
  const [ticked, setTicked] = useState<number[]>([]);
  const [hasOpenRenewal, setHasOpenRenewal] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    fetch(`/api/licenses/${licenseId}/renewal`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.open) {
          setHasOpenRenewal(true);
          setTicked(JSON.parse(data.open.checklist));
        }
      })
      .catch(() => {});
  }, [licenseId]);

  const checked: Record<number, boolean> = Object.fromEntries(ticked.map((i) => [i, true]));

  async function toggle(i: number) {
    const next = ticked.includes(i) ? ticked.filter((x) => x !== i) : [...ticked, i];
    setTicked(next);
    setSaveError("");
    try {
      if (!hasOpenRenewal) {
        const start = await fetch(`/api/licenses/${licenseId}/renewal`, { method: "POST" });
        if (!start.ok) throw new Error();
        setHasOpenRenewal(true);
      }
      const res = await fetch(`/api/licenses/${licenseId}/renewal`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checklist: next }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setSaveError("Couldn't save that tick. Try again.");
    }
  }

  const doneCount = ticked.length;

  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 px-4">
      <div className="bg-surface rounded-2xl shadow-xl max-w-md w-full p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h3 className="text-[15px] font-semibold text-ink">Renewal checklist</h3>
            <p className="text-[13px] text-ink-faint mt-0.5">{licenseName} · {typeLabel}</p>
          </div>
          <button
            onClick={onClose}
            className="text-ink-faint hover:text-ink text-lg leading-none px-1"
          >
            ×
          </button>
        </div>

        <p className="text-[12px] text-ink-faint mt-3 mb-4">
          {doneCount}/{items.length} prepared
        </p>

        <ul className="space-y-2.5 mb-4">
          {items.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <button
                onClick={() => toggle(i)}
                className={`mt-0.5 shrink-0 w-4 h-4 rounded border flex items-center justify-center transition ${
                  checked[i]
                    ? "bg-brand border-brand text-white"
                    : "border-line bg-surface"
                }`}
              >
                {checked[i] && (
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M1.5 5L4 7.5L8.5 2" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
              <div>
                <p className={`text-[13px] leading-snug ${checked[i] ? "text-ink-faint line-through" : "text-ink"}`}>
                  {item.text}
                </p>
                {item.note && (
                  <p className="text-[12px] text-ink-faint mt-0.5">{item.note}</p>
                )}
              </div>
            </li>
          ))}
        </ul>

        {saveError && <p className="text-[12px] text-critical mb-3">{saveError}</p>}
        <p className="text-[12.5px] mb-4">
          <Link href={`/licenses/${licenseId}`} className="text-brand font-medium hover:underline">
            Track submission, payment and approval →
          </Link>
        </p>

        <p className="text-[11px] text-ink-faint border-t border-line pt-3">
          General guidance based on published DHA/MOHAP/DOH requirements — exact
          documents vary by emirate, facility type, and change periodically.
          Confirm the current list with the issuing authority before submitting.
        </p>
      </div>
    </div>
  );
}
