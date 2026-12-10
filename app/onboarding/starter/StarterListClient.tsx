"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { EMIRATES, defaultEmirateFor, getStarterLicenses, type Emirate } from "@/lib/starterLicenses";

const INPUT =
  "bg-paper border border-line rounded-md px-2.5 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand";

export default function StarterListClient({ regulator }: { regulator: string }) {
  const router = useRouter();
  const [emirate, setEmirate] = useState<Emirate>(defaultEmirateFor(regulator));
  const items = useMemo(() => getStarterLicenses(regulator, emirate), [regulator, emirate]);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [dates, setDates] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isChecked = (key: string, recommended: boolean) =>
    recommended ? !unticked.has(key) : ticked.has(key);

  function toggle(key: string, recommended: boolean) {
    const update = (prev: Set<string>) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    };
    if (recommended) setUnticked(update);
    else setTicked(update);
  }

  // Only Dubai clinics can be DHA/DHCR, only Abu Dhabi DOH.
  const emirateOptions =
    regulator === "MOHAP" || !["DHA", "DHCR", "DOH"].includes(regulator)
      ? EMIRATES
      : [defaultEmirateFor(regulator)];

  async function handleSave() {
    setError("");
    const chosen = items.filter((i) => isChecked(i.key, i.recommended));
    if (chosen.length === 0) {
      router.push("/dashboard");
      return;
    }
    const missing = chosen.filter((i) => !dates[i.key]);
    if (missing.length > 0) {
      setError(`Add an expiry date for: ${missing.map((i) => i.name).join(", ")}. Or untick them and add them later.`);
      return;
    }
    setSaving(true);
    const res = await fetch("/api/onboarding/starter-licenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emirate, items: chosen.map((i) => ({ key: i.key, expiryDate: dates[i.key] })) }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      const data = await res?.json().catch(() => null);
      setError(data?.error || "Couldn't add these. Try again.");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="min-h-screen bg-paper px-6 py-12 sm:py-16">
      <div className="w-full max-w-2xl mx-auto">
        <p className="text-[13px] text-ink-faint mb-10">Compliance Tracker · Starter list</p>
        <h1 className="text-[24px] font-semibold text-ink tracking-[-0.015em] leading-tight mb-2">
          Add the licenses your clinic needs
        </h1>
        <p className="text-ink-faint text-[15px] mb-6 max-w-[60ch]">
          These are the permits a {regulator} clinic usually has to keep valid. Tick the ones you hold and enter
          each expiry date. Requirements change, so confirm the list with your authority.
        </p>

        <label className="flex items-center gap-3 mb-6 text-[14px] text-ink">
          Emirate
          <select
            value={emirate}
            onChange={(e) => setEmirate(e.target.value as Emirate)}
            disabled={emirateOptions.length === 1}
            className={INPUT}
          >
            {emirateOptions.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </label>

        <div className="border-t border-line-strong">
          {items.map((item) => {
            const checked = isChecked(item.key, item.recommended);
            return (
              <div
                key={item.key}
                className={`flex flex-wrap items-start gap-3 border-b border-line px-1 py-3.5 ${checked ? "bg-brand-soft/50" : ""}`}
              >
                <label className="flex items-start gap-3 flex-1 min-w-[240px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(item.key, item.recommended)}
                    className="mt-0.5 w-4 h-4 accent-brand"
                  />
                  <span>
                    <span className="block text-[14px] font-medium text-ink">{item.name}</span>
                    <span className="block text-[13px] text-ink-faint">
                      {item.authority} · {item.note}
                    </span>
                  </span>
                </label>
                {checked && (
                  <label className="flex items-center gap-2 text-[12.5px] text-ink-soft">
                    Expires
                    <input
                      type="date"
                      value={dates[item.key] ?? ""}
                      onChange={(e) => setDates((d) => ({ ...d, [item.key]: e.target.value }))}
                      className={INPUT}
                      aria-label={`${item.name} expiry date`}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-critical border-s-2 border-critical ps-3 py-1 mt-4">
            {error}
          </p>
        )}

        <div className="flex items-center gap-4 mt-8">
          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-ink text-white rounded-md px-5 py-2.5 text-[15px] font-medium hover:bg-brand-dark transition disabled:opacity-50"
          >
            {saving ? "Adding…" : "Add selected"}
          </button>
          <button onClick={() => router.push("/dashboard")} className="text-[14px] text-ink-faint hover:text-ink">
            Skip for now
          </button>
        </div>
      </div>
    </div>
  );
}
