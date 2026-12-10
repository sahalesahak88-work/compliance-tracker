"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveLocaleCookie, type Locale } from "@/lib/locale";

// Lets a clinic switch the layout to right-to-left. The interface copy is
// still English; this mirrors the layout and runway and uses IBM Plex Sans
// Arabic so Arabic names and notes read naturally.
export default function DirectionSection({ initialLocale }: { initialLocale: Locale }) {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>(initialLocale);

  function choose(next: Locale) {
    setLocale(next);
    saveLocaleCookie(next);
    router.refresh();
  }

  const options: { value: Locale; label: string; hint: string }[] = [
    { value: "en", label: "Left to right", hint: "English layout" },
    { value: "ar", label: "Right to left", hint: "Arabic layout, interface text stays English for now" },
  ];

  return (
    <section className="border-t border-line-strong pt-6">
      <h2 className="text-[15px] font-semibold text-ink mb-1">Layout direction</h2>
      <p className="text-[13px] text-ink-faint mb-5">Applies on this device only.</p>
      <fieldset className="border-t border-line">
        <legend className="sr-only">Layout direction</legend>
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex items-start gap-3 border-b border-line px-1 py-3 cursor-pointer transition ${
              locale === o.value ? "bg-brand-soft/50" : "hover:bg-surface"
            }`}
          >
            <input
              type="radio"
              name="direction"
              value={o.value}
              checked={locale === o.value}
              onChange={() => choose(o.value)}
              className="mt-0.5 w-4 h-4 accent-brand"
            />
            <span>
              <span className="block text-[14px] font-medium text-ink">{o.label}</span>
              <span className="block text-[13px] text-ink-faint">{o.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}
