// One display format for every date in the app, emails and exports:
// dd MMM yyyy, e.g. "09 Jun 2027". Storage stays ISO.
//
// - Calendar dates ("2027-06-09") are shown as-is, with no time zone
//   shift, so an expiry date never moves a day in the browser.
// - Timestamps (SQLite "2026-12-10 18:30:00" in UTC, ISO strings with a
//   time, Date objects) are shown as the day in UAE time (Asia/Dubai).
//
// Month names come from a fixed list rather than Intl, because some
// ICU versions print "Sept" for en-GB.

export const DISPLAY_TIME_ZONE = "Asia/Dubai";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const SLASH_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function compose(y: number, m: number, d: number): string {
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}`;
}

// Calendar day (y, m, d) of an instant in the given time zone.
export function dayPartsInZone(date: Date, timeZone = DISPLAY_TIME_ZONE): [number, number, number] {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return [get("year"), get("month"), get("day")];
}

function toInstant(value: string): Date {
  // SQLite CURRENT_TIMESTAMP: "YYYY-MM-DD HH:MM:SS", UTC with no marker.
  const sqlite = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value);
  if (sqlite) return new Date(value.replace(" ", "T") + "Z");
  return new Date(value);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "string") {
    const m = DATE_ONLY.exec(value.trim());
    if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) {
      return compose(Number(m[1]), Number(m[2]), Number(m[3]));
    }
    // Older slash dates from early CSV imports ("06/09/2027", read the
    // way JS Date reads them: month/day/year) are calendar days too.
    const slash = SLASH_DATE.exec(value.trim());
    if (slash && +slash[1] >= 1 && +slash[1] <= 12 && +slash[2] >= 1 && +slash[2] <= 31) {
      return compose(Number(slash[3]), Number(slash[1]), Number(slash[2]));
    }
  }
  const instant = typeof value === "string" ? toInstant(value.trim()) : value;
  if (Number.isNaN(instant.getTime())) return typeof value === "string" ? value : "";
  return compose(...dayPartsInZone(instant));
}

// Today's date, dd MMM yyyy, in UAE time.
export function formatToday(now = new Date()): string {
  return formatDate(now);
}

// "December 2026" for calendar headings.
export function formatMonthYear(year: number, monthIndex: number): string {
  return `${MONTHS_LONG[monthIndex]} ${year}`;
}

// Calendar parts of a stored date. "YYYY-MM-DD..." is read directly,
// with no time zone shift. Older non-ISO values (e.g. "06/09/2027" from
// early CSV imports) fall back to the browser's Date parsing.
export function isoDateParts(value: string): [number, number, number] {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    return [Number(value.slice(0, 4)), Number(value.slice(5, 7)), Number(value.slice(8, 10))];
  }
  const slash = SLASH_DATE.exec(value.trim());
  if (slash) return [Number(slash[3]), Number(slash[1]), Number(slash[2])];
  const d = new Date(value);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()];
}

// Reads a date typed into a CSV import and returns it as ISO
// "yyyy-mm-dd", or null if it can't be read with certainty.
// Accepts: 2027-06-09, 09/06/2027, 9-6-2027, 09.06.2027, 09 Jun 2027,
// 9 June 2027. Numeric dates are always day first (UAE format), never
// US month/day. Impossible days such as 31/02/2027 are rejected.
export function parseImportDate(value: string | null | undefined): string | null {
  const s = (value ?? "").trim();
  if (!s) return null;
  let y: number, m: number, d: number;
  let match: RegExpExecArray | null;
  if ((match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) {
    [y, m, d] = [+match[1], +match[2], +match[3]];
  } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) {
    [d, m, y] = [+match[1], +match[2], +match[3]];
  } else if ((match = /^(\d{1,2})[\s-]+([A-Za-z]+)\.?,?[\s-]+(\d{4})$/.exec(s))) {
    const name = match[2].toLowerCase();
    const idx = name.length >= 3
      ? MONTHS_LONG.findIndex((full) => full.toLowerCase().startsWith(name) || (name === "sept" && full === "September"))
      : -1;
    if (idx < 0) return null;
    [d, m, y] = [+match[1], idx + 1, +match[3]];
  } else {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 2200) return null;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > daysInMonth) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
