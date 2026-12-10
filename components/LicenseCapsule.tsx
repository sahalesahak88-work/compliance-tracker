// The runway capsule for a single item: a full-width 12-month track with
// a capsule that starts at "today" and ends at the due date, so its length
// is the time left. Shared by the license detail header; the dashboard
// runway draws its rows with the same rules.

export const HORIZON_DAYS = 365;
const DAY_MS = 1000 * 60 * 60 * 24;

export function daysUntil(date: string): number {
  return Math.ceil((new Date(date).getTime() - Date.now()) / DAY_MS);
}

export function describeDays(daysLeft: number): string {
  if (daysLeft < 0) {
    const n = Math.abs(daysLeft);
    return `Expired ${n} ${n === 1 ? "day" : "days"} ago`;
  }
  if (daysLeft === 0) return "Expires today";
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
}

export function capsuleFill(daysLeft: number): string {
  if (daysLeft <= 30) return "bg-signal";
  if (daysLeft <= 90) return "bg-amber";
  return "bg-dock";
}

const MARKS = [
  { day: 0, label: "Today" },
  { day: 90, label: "90 days" },
  { day: 180, label: "6 months" },
  { day: HORIZON_DAYS, label: "12 months" },
];

export default function LicenseCapsule({
  daysLeft,
  showAxis = true,
}: {
  daysLeft: number;
  showAxis?: boolean;
}) {
  const expired = daysLeft < 0;
  const beyond = daysLeft > HORIZON_DAYS;
  const pct = (Math.min(Math.max(daysLeft, 0), HORIZON_DAYS) / HORIZON_DAYS) * 100;

  return (
    <div className="w-full">
      <div className="relative h-5" aria-hidden="true">
        {/* empty track */}
        <span className="absolute inset-0 rounded-full bg-line" />
        {/* guides at 30 / 90 / 180 days */}
        {[30, 90, 180].map((d) => (
          <span
            key={d}
            className="absolute -top-1 -bottom-1 w-px bg-line-strong"
            style={{ insetInlineStart: `${(d / HORIZON_DAYS) * 100}%` }}
          />
        ))}
        {expired ? (
          // Hollow, struck capsule: the item has run out of time
          <span className="absolute inset-y-0 start-0 w-16 rounded-full border-2 border-dashed border-signal bg-paper">
            <span className="absolute inset-x-1.5 top-1/2 h-0.5 -translate-y-1/2 bg-signal" />
          </span>
        ) : (
          <span
            className={`runway-capsule absolute inset-y-0 start-0 rounded-full ${capsuleFill(daysLeft)} ${beyond ? "rounded-e-none" : ""}`}
            style={{ width: `max(1.25rem, ${pct}%)` }}
          />
        )}
      </div>
      {showAxis && (
        <div className="relative h-5 mt-2 text-[12px] text-ink-faint hidden sm:block" aria-hidden="true">
          {/* 30 days keeps its guide but no label, it would collide with "Today" */}
          {MARKS.map((m) => {
            const edge =
              m.day === 0
                ? ""
                : m.day === HORIZON_DAYS
                  ? "-translate-x-full rtl:translate-x-full"
                  : "-translate-x-1/2 rtl:translate-x-1/2";
            return (
              <span
                key={m.day}
                className={`absolute top-0 whitespace-nowrap ${edge}`}
                style={{ insetInlineStart: `${(m.day / HORIZON_DAYS) * 100}%` }}
              >
                {m.label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
