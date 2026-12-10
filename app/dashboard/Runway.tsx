"use client";

import { useState } from "react";
import Link from "next/link";

interface RunwayItem {
  id: string;
  name: string;
  expiryDate: string;
}

const HORIZON_DAYS = 365;
const VISIBLE_ROWS = 8;
const DAY_MS = 1000 * 60 * 60 * 24;

const MARKS = [
  { day: 0, label: "Today" },
  { day: 30, label: "30 days" },
  { day: 90, label: "90 days" },
  { day: 180, label: "6 months" },
  { day: 365, label: "12 months" },
];

function daysUntil(expiryDate: string): number {
  return Math.ceil((new Date(expiryDate).getTime() - Date.now()) / DAY_MS);
}

function formatDate(expiryDate: string): string {
  return new Date(expiryDate).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function describe(daysLeft: number): string {
  if (daysLeft < 0) {
    const n = Math.abs(daysLeft);
    return `Expired ${n} ${n === 1 ? "day" : "days"} ago`;
  }
  if (daysLeft === 0) return "Expires today";
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
}

function fillFor(daysLeft: number): string {
  if (daysLeft <= 30) return "bg-signal";
  if (daysLeft <= 90) return "bg-amber";
  return "bg-dock";
}

export default function Runway({ items }: { items: RunwayItem[] }) {
  const [showAll, setShowAll] = useState(false);

  const rows = items
    .map((item) => ({ ...item, daysLeft: daysUntil(item.expiryDate) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const urgent = rows.filter((r) => r.daysLeft <= 30).length;
  const expiredRows = rows.filter((r) => r.daysLeft < 0).reverse();
  const upcoming = rows.filter((r) => r.daysLeft >= 0);
  const shown = showAll ? upcoming : upcoming.slice(0, VISIBLE_ROWS);

  const headline =
    rows.length === 0
      ? "Nothing tracked yet"
      : urgent === 0
        ? "Nothing expires in the next 30 days"
        : urgent === 1
          ? "1 item needs action within 30 days"
          : `${urgent} items need action within 30 days`;

  return (
    <section aria-labelledby="runway-heading" className="mb-12">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 mb-6">
        <h2
          id="runway-heading"
          className="text-[24px] font-medium text-ink leading-tight tracking-[-0.015em]"
        >
          {headline}
        </h2>
        <p className="text-[13px] text-ink-faint">
          {rows.length} tracked. Each bar runs from today to the due date.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-[14px] text-ink-soft max-w-prose">
          Add your first license or certificate and it will appear here, ordered by
          what expires soonest.
        </p>
      ) : (
        <>
          {expiredRows.length > 0 && (
            <div className="mb-8">
              <h3 className="text-[14px] font-semibold text-critical mb-2">
                Already expired ({expiredRows.length})
              </h3>
              <ul className="border-t border-critical/30">
                {expiredRows.map((r) => (
                  <li key={r.id} className="border-b border-line">
                    <Link
                      href={`/licenses/${r.id}`}
                      className="flex flex-wrap items-baseline justify-between gap-x-6 py-2 group"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-7 h-3 rounded-full border-2 border-dashed border-signal shrink-0"
                        />
                        <span className="text-[14.5px] font-medium text-ink truncate group-hover:underline underline-offset-2">
                          {r.name}
                        </span>
                      </span>
                      <span className="text-[12.5px] text-critical">
                        {describe(r.daysLeft)}
                        <span className="text-ink-faint"> · {formatDate(r.expiryDate)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Time axis, aligned with the track column below */}
          <div className="hidden sm:grid grid-cols-[13rem_1fr] gap-x-6" aria-hidden="true">
            <div />
            <div className="relative h-6 text-[12px] text-ink-faint">
              {MARKS.map((m) => {
                const left = (m.day / HORIZON_DAYS) * 100;
                const edge =
                  m.day === 0
                    ? ""
                    : m.day === HORIZON_DAYS
                      ? "-translate-x-full rtl:translate-x-full"
                      : "-translate-x-1/2 rtl:translate-x-1/2";
                return (
                  <span key={m.day} className={`absolute top-0 whitespace-nowrap ${edge}`} style={{ insetInlineStart: `${left}%` }}>
                    {m.label}
                  </span>
                );
              })}
            </div>
          </div>

          <ul className="border-t border-line-strong">
            {shown.map((r) => {
              const beyond = r.daysLeft > HORIZON_DAYS;
              const pct = (Math.min(r.daysLeft, HORIZON_DAYS) / HORIZON_DAYS) * 100;
              return (
                <li key={r.id} className="border-b border-line">
                  <Link
                    href={`/licenses/${r.id}`}
                    className="grid grid-cols-1 sm:grid-cols-[13rem_1fr] gap-x-6 gap-y-2 py-3.5 group"
                  >
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-medium text-ink truncate group-hover:underline underline-offset-2">
                        {r.name}
                      </p>
                      <p className={`text-[12.5px] ${r.daysLeft <= 30 ? "text-critical" : "text-ink-faint"}`}>
                        {describe(r.daysLeft)}
                        <span className="text-ink-faint"> · {formatDate(r.expiryDate)}</span>
                      </p>
                    </div>
                    <div className="relative h-7 self-center">
                      {/* guides at 30 / 90 / 180 days */}
                      {[30, 90, 180].map((d) => (
                        <span
                          key={d}
                          aria-hidden="true"
                          className="absolute top-0 bottom-0 w-px bg-line"
                          style={{ insetInlineStart: `${(d / HORIZON_DAYS) * 100}%` }}
                        />
                      ))}
                      <span aria-hidden="true" className="absolute top-0 bottom-0 start-0 w-px bg-ink" />
                      <span
                        className={`runway-capsule absolute start-0 top-1 bottom-1 rounded-full ${fillFor(r.daysLeft)} ${beyond ? "rounded-e-none" : ""}`}
                        style={{ width: `max(1.75rem, ${pct}%)` }}
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>

          {upcoming.length > VISIBLE_ROWS && (
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              className="mt-3 text-[13px] font-medium text-ink underline underline-offset-4 decoration-line-strong hover:decoration-ink"
            >
              {showAll ? "Show fewer" : `Show all ${upcoming.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
