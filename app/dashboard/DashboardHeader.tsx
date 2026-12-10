"use client";

import type { Clinic } from "@/lib/models";

interface Props {
  clinic: Omit<Clinic, "password">;
  onLogout: () => void;
}

export default function DashboardHeader({ clinic, onLogout }: Props) {
  return (
    <header className="bg-surface border-b border-line">
      <div className="max-w-5xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-brand flex items-center justify-center text-white font-semibold text-[15px] shrink-0">
            {clinic.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-[15px] font-semibold text-ink leading-tight tracking-[-0.01em]">
              {clinic.name}
            </h1>
            <p className="text-[12.5px] text-ink-faint leading-tight mt-0.5">
              {clinic.authority} &middot; {clinic.email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <a
            href="/settings"
            className="text-[13px] font-medium text-ink-faint hover:text-ink transition"
          >
            Settings
          </a>
          <button
            onClick={onLogout}
            className="text-[13px] font-medium text-ink-faint hover:text-ink transition"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
