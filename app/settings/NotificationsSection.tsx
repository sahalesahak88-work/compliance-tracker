"use client";

import { useState } from "react";

// Per-user switch for the Monday digest email, plus a link to preview
// this week's digest in the browser.
export default function NotificationsSection({ initialWeeklyDigest }: { initialWeeklyDigest: boolean }) {
  const [enabled, setEnabled] = useState(initialWeeklyDigest);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    const next = !enabled;
    setSaving(true);
    setError("");
    const res = await fetch("/api/settings/digest", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weeklyDigest: next }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setError("Couldn't save. Try again.");
      return;
    }
    setEnabled(next);
  }

  return (
    <section className="bg-surface rounded-2xl border border-line p-7">
      <h2 className="text-[15px] font-semibold text-ink mb-1">Notifications</h2>
      <p className="text-[13px] text-ink-faint mb-5">
        A Monday email listing what has expired, what lapses in the next 90 days, and where each renewal stands.
      </p>
      <label className="flex items-center gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={toggle}
          disabled={saving}
          className="w-4 h-4 accent-[var(--color-brand)]"
        />
        <span className="text-[14px] text-ink">Send me the weekly digest</span>
      </label>
      {error && <p className="text-[13px] text-critical mt-3">{error}</p>}
      <a
        href="/api/digest/preview"
        target="_blank"
        rel="noopener"
        className="inline-block text-[13px] font-medium text-brand hover:underline mt-4"
      >
        Preview this week&apos;s digest
      </a>
    </section>
  );
}
