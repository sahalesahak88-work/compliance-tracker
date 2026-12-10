"use client";

import { useState } from "react";
import type { CpdEntry, License } from "@/lib/models";
import { CPD_STATE_LABELS, describeCpdStatus, getCpdStatus } from "@/lib/cpd";
import { localToday } from "@/lib/penalties";

function formatDate(date: string): string {
  return new Date(date.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const STATE_CLASS: Record<string, string> = {
  complete: "text-good bg-good-soft",
  on_track: "text-ink bg-brand-soft",
  behind: "text-critical bg-critical-soft",
  no_target: "text-ink-soft bg-line",
};

const fieldClass =
  "bg-paper border border-line rounded-md px-2.5 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand";

// CPD / CME log and progress for a staff credential.
export default function CpdPanel({
  license,
  initialEntries,
  onChange,
}: {
  license: License;
  initialEntries: CpdEntry[];
  onChange?: () => void;
}) {
  const [entries, setEntries] = useState(initialEntries);
  const [activityDate, setActivityDate] = useState("");
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [points, setPoints] = useState("");
  const [inSpecialty, setInSpecialty] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const status = getCpdStatus(license, entries, localToday());
  const pct = status.target ? Math.min(100, Math.round((status.earned / status.target) * 100)) : 0;

  // Refresh the list and the history; a failure here leaves the
  // optimistic list in place rather than reporting the save as failed.
  async function reload() {
    try {
      const res = await fetch(`/api/licenses/${license.id}/cpd`);
      if (res.ok) setEntries(await res.json());
      onChange?.();
    } catch {
      // keep the local list
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/licenses/${license.id}/cpd`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activityDate, title, provider, points, inSpecialty }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not save the activity.");
        return;
      }
      const saved = (await res.json()) as CpdEntry;
      setEntries((prev) => [saved, ...prev].sort((a, b) => b.activityDate.localeCompare(a.activityDate)));
      setTitle("");
      setProvider("");
      setPoints("");
      void reload();
    } catch {
      setError("Could not save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(entryId: string) {
    setPendingDelete(null);
    setError("");
    try {
      const res = await fetch(`/api/licenses/${license.id}/cpd/${entryId}`, { method: "DELETE" });
      if (!res.ok) {
        setError("Could not remove the activity.");
        return;
      }
    } catch {
      setError("Could not remove the activity. Check your connection and try again.");
      return;
    }
    setEntries((prev) => prev.filter((e) => e.id !== entryId));
    void reload();
  }

  return (
    <section className="border-t border-line-strong pt-6 mt-10" aria-labelledby="cpd-heading">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
        <h2 id="cpd-heading" className="text-[15px] font-semibold text-ink">
          CPD / CME
        </h2>
        <span className={`text-[12px] font-medium rounded-full px-2.5 py-0.5 ${STATE_CLASS[status.state]}`}>
          {CPD_STATE_LABELS[status.state]}
        </span>
      </div>

      <p className="text-[14px] text-ink">{describeCpdStatus(status)}</p>
      <p className="text-[12.5px] text-ink-faint mt-1">
        Cycle {formatDate(status.cycleStart)} to {formatDate(status.cycleEnd)} ({status.cycleYears}{" "}
        {status.cycleYears === 1 ? "year" : "years"})
        {status.annualTarget !== null &&
          ` · ${status.annualTarget} points a year${status.targetSource === "authority" ? ` (${license.authority} rule for ${license.profession})` : " (your target)"}`}
        {status.targetSource === null && " · Set the authority and profession, or the points needed per year, on this credential."}
      </p>
      {status.target !== null && (
        <div
          className="h-2 bg-line rounded-full mt-3 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={status.target}
          aria-valuenow={status.earned}
          aria-label="CPD progress"
        >
          <div
            className={`h-full ${status.state === "behind" ? "bg-critical" : "bg-brand"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-2 mt-5">
        <label className="text-[12px] text-ink-soft">
          Date
          <input type="date" required value={activityDate} onChange={(e) => setActivityDate(e.target.value)} className={`${fieldClass} block mt-1`} />
        </label>
        <label className="text-[12px] text-ink-soft flex-1 min-w-[12rem]">
          Activity
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. ACLS refresher" className={`${fieldClass} block w-full mt-1`} />
        </label>
        <label className="text-[12px] text-ink-soft">
          Provider
          <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="optional" className={`${fieldClass} block mt-1 w-36`} />
        </label>
        <label className="text-[12px] text-ink-soft">
          Points
          <input type="number" required min="0.5" max="500" step="0.5" value={points} onChange={(e) => setPoints(e.target.value)} className={`${fieldClass} block mt-1 w-20`} />
        </label>
        <label className="text-[12.5px] text-ink-soft flex items-center gap-1.5 py-1.5">
          <input type="checkbox" checked={inSpecialty} onChange={(e) => setInSpecialty(e.target.checked)} />
          In specialty
        </label>
        <button
          type="submit"
          disabled={saving}
          className="bg-brand text-white text-[13px] font-medium rounded-md px-3.5 py-1.5 hover:bg-brand-dark transition disabled:opacity-50"
        >
          {saving ? "Saving…" : "Log activity"}
        </button>
      </form>

      {error && <p className="text-[13px] text-critical bg-critical-soft rounded-md px-3 py-2 mt-3">{error}</p>}

      {entries.length === 0 ? (
        <p className="text-[13px] text-ink-faint mt-4">No CPD activities logged yet.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line mt-4">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 py-3">
              <span className="text-[13px] text-ink-faint w-24 shrink-0">{formatDate(entry.activityDate)}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] text-ink font-medium truncate">{entry.title}</p>
                <p className="text-[12px] text-ink-faint">
                  {entry.provider ? `${entry.provider} · ` : ""}
                  {entry.inSpecialty ? "In specialty" : "General"}
                  {entry.createdByName ? ` · logged by ${entry.createdByName}` : ""}
                </p>
              </div>
              <span className="text-[14px] text-ink tabular-nums">{entry.points} pts</span>
              {pendingDelete === entry.id ? (
                <span className="flex items-center gap-1">
                  <button onClick={() => handleDelete(entry.id)} className="text-[13px] text-white bg-critical rounded-md px-2.5 py-1">
                    Delete
                  </button>
                  <button onClick={() => setPendingDelete(null)} className="text-[13px] text-ink-soft px-2 py-1">
                    Keep
                  </button>
                </span>
              ) : (
                <button
                  onClick={() => setPendingDelete(entry.id)}
                  className="text-[13px] text-critical hover:bg-critical-soft px-2 py-1 rounded-md"
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
