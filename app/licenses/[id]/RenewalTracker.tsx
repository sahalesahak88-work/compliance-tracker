"use client";

import { useEffect, useRef, useState } from "react";
import type { Renewal } from "@/lib/models";
import type { ChecklistItem } from "@/lib/renewalChecklists";

export interface RenewalState {
  open: Renewal | null;
  past: Renewal[];
  checklist: ChecklistItem[];
}

const STEPS = [
  { stage: "preparing", label: "Preparing", at: "createdAt" },
  { stage: "submitted", label: "Submitted", at: "submittedAt" },
  { stage: "paid", label: "Paid", at: "paidAt" },
  { stage: "approved", label: "Approved", at: "approvedAt" },
  { stage: "completed", label: "Renewed", at: "completedAt" },
] as const;

const NEXT_ACTION: Record<string, { stage: string; label: string } | undefined> = {
  preparing: { stage: "submitted", label: "Mark as submitted" },
  submitted: { stage: "paid", label: "Mark fees paid" },
  paid: { stage: "approved", label: "Mark as approved" },
};

function shortDate(value: string | null): string {
  if (!value) return "";
  return new Date(value.replace(" ", "T") + "Z").toLocaleDateString();
}

const inputClass =
  "bg-paper border border-line rounded-md px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand";

export default function RenewalTracker({
  licenseId,
  expiryDate,
  dueDateLabel,
  initialState,
  onRenewed,
}: {
  licenseId: string;
  expiryDate: string;
  dueDateLabel: string;
  initialState: RenewalState;
  onRenewed?: () => void;
}) {
  const [state, setState] = useState(initialState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newExpiry, setNewExpiry] = useState("");
  const open = state.open;

  const [ref, setRef] = useState(open?.applicationRef ?? "");
  const [fee, setFee] = useState(open?.feeAmount ?? "");
  const [notes, setNotes] = useState(open?.notes ?? "");

  async function call(method: "POST" | "PATCH", body?: Record<string, unknown>) {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/licenses/${licenseId}/renewal`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return null;
      }
      setState({ open: data.open, past: data.past, checklist: data.checklist });
      if (data.open) {
        setRef(data.open.applicationRef ?? "");
        setFee(data.open.feeAmount ?? "");
        setNotes(data.open.notes ?? "");
      }
      return data;
    } catch {
      setError("Couldn't reach the server. Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  // The item can also be renewed from the main card's Renew button,
  // which closes any open renewal server-side; reload when the expiry
  // date changes so this section doesn't show a stale open renewal.
  const lastExpiry = useRef(expiryDate);
  useEffect(() => {
    if (lastExpiry.current === expiryDate) return;
    lastExpiry.current = expiryDate;
    fetch(`/api/licenses/${licenseId}/renewal`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setState({ open: data.open, past: data.past, checklist: data.checklist });
      })
      .catch(() => {});
  }, [expiryDate, licenseId]);

  const ticked: number[] = open ? JSON.parse(open.checklist) : [];

  function toggle(i: number) {
    if (!open) return;
    const next = ticked.includes(i) ? ticked.filter((x) => x !== i) : [...ticked, i];
    // Tick immediately; the server response then replaces the state.
    setState((prev) => (prev.open ? { ...prev, open: { ...prev.open, checklist: JSON.stringify(next) } } : prev));
    call("PATCH", { checklist: next });
  }

  async function complete() {
    if (!newExpiry) return;
    const data = await call("PATCH", { stage: "completed", expiryDate: newExpiry });
    if (data) {
      setNewExpiry("");
      onRenewed?.();
    }
  }

  const detailsDirty =
    open && (ref !== (open.applicationRef ?? "") || fee !== (open.feeAmount ?? "") || notes !== (open.notes ?? ""));

  const currentIndex = open ? STEPS.findIndex((s) => s.stage === open.stage) : -1;
  const lastCompleted = state.past.find((r) => r.stage === "completed");

  return (
    <section className="border-t border-line-strong pt-6 mt-10">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h2 className="text-[15px] font-semibold text-ink">Renewal progress</h2>
        {open && (
          <span className="text-[12.5px] text-ink-faint">
            Started {shortDate(open.createdAt)}
            {open.startedByName ? ` by ${open.startedByName}` : ""}
          </span>
        )}
      </div>

      {error && <p className="text-[13px] text-critical bg-critical-soft rounded-md px-3 py-2 mb-3">{error}</p>}

      {!open ? (
        <div className="flex items-center gap-3 flex-wrap">
          <p className="text-[13px] text-ink-faint flex-1 min-w-[220px]">
            {lastCompleted
              ? `Last renewed ${shortDate(lastCompleted.completedAt)}. Start tracking the next renewal when you begin the paperwork.`
              : "Track this renewal through the authority checklist: documents, submission, fees and approval."}
          </p>
          <button
            onClick={() => call("POST")}
            disabled={busy}
            className="bg-brand text-white text-[13px] font-medium rounded-md px-3.5 py-1.5 hover:bg-brand-dark transition disabled:opacity-50"
          >
            Start renewal
          </button>
        </div>
      ) : (
        <>
          <ol className="flex items-start gap-0 mb-6" aria-label="Renewal stages">
            {STEPS.map((step, i) => {
              const done = i <= currentIndex;
              const at = open[step.at as keyof Renewal] as string | null;
              return (
                <li key={step.stage} className="flex-1 min-w-0">
                  <div className="flex items-center">
                    <span
                      className={`w-3 h-3 rounded-full shrink-0 border-2 ${
                        done ? "bg-good border-good" : "bg-surface border-line-strong"
                      } ${i === currentIndex ? "ring-4 ring-good-soft" : ""}`}
                    />
                    {i < STEPS.length - 1 && (
                      <span className={`h-0.5 flex-1 ${i < currentIndex ? "bg-good" : "bg-line"}`} />
                    )}
                  </div>
                  <p className={`text-[12.5px] mt-1.5 ${done ? "text-ink font-medium" : "text-ink-faint"}`}>
                    {step.label}
                  </p>
                  <p className="text-[11.5px] text-ink-faint tabular-nums">{done && i > 0 ? shortDate(at) : ""}</p>
                </li>
              );
            })}
          </ol>

          <h3 className="text-[13px] font-semibold text-ink mb-2">
            Checklist{" "}
            <span className="text-ink-faint font-normal">
              {ticked.length} of {state.checklist.length} done
            </span>
          </h3>
          <ul className="space-y-1 mb-6">
            {state.checklist.map((item, i) => (
              <li key={i}>
                <label className="flex items-start gap-2.5 py-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ticked.includes(i)}
                    onChange={() => toggle(i)}
                    disabled={busy}
                    className="mt-0.5 accent-[var(--color-good)]"
                  />
                  <span>
                    <span className={`text-[13.5px] ${ticked.includes(i) ? "text-ink-faint line-through" : "text-ink"}`}>
                      {item.text}
                    </span>
                    {item.note && <span className="block text-[12px] text-ink-faint">{item.note}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <label className="text-[12.5px] text-ink-faint">
              Application / reference number
              <input value={ref} onChange={(e) => setRef(e.target.value)} className={`${inputClass} w-full mt-1`} />
            </label>
            <label className="text-[12.5px] text-ink-faint">
              Fee paid
              <input
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                placeholder="e.g. AED 1,500"
                className={`${inputClass} w-full mt-1`}
              />
            </label>
            <label className="text-[12.5px] text-ink-faint sm:col-span-2">
              Notes
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputClass} w-full mt-1`} />
            </label>
          </div>
          {detailsDirty && (
            <button
              onClick={() => call("PATCH", { applicationRef: ref, feeAmount: fee, notes })}
              disabled={busy}
              className="text-[13px] font-medium text-ink border border-line rounded-md px-3.5 py-1.5 hover:bg-brand-soft mb-4"
            >
              Save details
            </button>
          )}

          <div className="flex items-center gap-2 flex-wrap mt-2">
            {NEXT_ACTION[open.stage] && (
              <button
                onClick={() => call("PATCH", { stage: NEXT_ACTION[open.stage]!.stage })}
                disabled={busy}
                className="bg-brand text-white text-[13px] font-medium rounded-md px-3.5 py-1.5 hover:bg-brand-dark transition disabled:opacity-50"
              >
                {NEXT_ACTION[open.stage]!.label}
              </button>
            )}
            {open.stage === "approved" && (
              <>
                <label className="text-[13px] text-ink-soft" htmlFor="renewal-new-expiry">
                  New {dueDateLabel.toLowerCase()}
                </label>
                <input
                  id="renewal-new-expiry"
                  type="date"
                  value={newExpiry}
                  onChange={(e) => setNewExpiry(e.target.value)}
                  className={inputClass}
                />
                <button
                  onClick={complete}
                  disabled={busy || !newExpiry}
                  className="bg-brand text-white text-[13px] font-medium rounded-md px-3.5 py-1.5 hover:bg-brand-dark transition disabled:opacity-50"
                >
                  Complete renewal
                </button>
              </>
            )}
            {currentIndex > 0 && (
              <button
                onClick={() => call("PATCH", { stage: STEPS[currentIndex - 1].stage })}
                disabled={busy}
                className="text-[13px] text-ink-soft hover:text-ink px-2 py-1.5"
              >
                Undo last step
              </button>
            )}
            <button
              onClick={() => call("PATCH", { stage: "cancelled" })}
              disabled={busy}
              className="text-[13px] text-critical hover:bg-critical-soft px-2.5 py-1.5 rounded-md ml-auto"
            >
              Cancel renewal
            </button>
          </div>
        </>
      )}
    </section>
  );
}
