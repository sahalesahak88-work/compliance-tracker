// What happens after a license expires: late-renewal fines, automatic
// cancellation, and how often to keep reminding the clinic.
//
// Plain data and date math (no node:sqlite import) so the dashboard,
// the detail page and the reminder cron can all share it.
//
// Only MOHAP publishes a clear rule we can apply:
// https://mohap.gov.ae/en/w/renew-a-health-facility-license
//   "fines will be calculated at a rate of 25% of the facility's basic
//   fees for every 30 days", for up to 6 months, after which the
//   license is cancelled automatically.
// Any part of a 30-day period counts as a full period here, so the
// estimate errs on the high side. Other authorities get the generic
// rule: monthly follow-up reminders, no fine estimate.

export interface LateRule {
  authority: string;
  finePercentPer30Days: number;
  // Fines stop growing after this many 30-day periods.
  maxFinePeriods: number;
  // License is cancelled this many months after expiry.
  cancelAfterMonths: number;
  sourceUrl: string;
}

export const LATE_RULES: Record<string, LateRule> = {
  MOHAP: {
    authority: "MOHAP",
    finePercentPer30Days: 25,
    maxFinePeriods: 6,
    cancelAfterMonths: 6,
    sourceUrl: "https://mohap.gov.ae/en/w/renew-a-health-facility-license",
  },
};

// Follow-up reminders after the first "expired" email, one every 30
// days. Without a known cancellation date we stop after a year.
export const FOLLOW_UP_INTERVAL_DAYS = 30;
export const GENERIC_MAX_FOLLOW_UPS = 12;

export function lateRuleFor(authority: string | null | undefined): LateRule | null {
  return (authority && LATE_RULES[authority]) || null;
}

// "AED 5,000", "5000.50", "5,000 dirhams" -> number. Null if no number.
export function parseFee(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = text.replace(/,/g, "").match(/\d+(\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function toUtcDay(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  // Clamp to the last day of the target month (31 Aug + 6 months = 28/29 Feb).
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

// Local calendar date (YYYY-MM-DD) in the clinic's time zone.
export function localToday(timeZone = "Asia/Dubai", now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export interface LateStatus {
  daysLate: number;
  // How many 30-day follow-ups are due by today (0 in the first 30 days).
  followUpsDue: number;
  maxFollowUps: number;
  rule: LateRule | null;
  finePeriods: number;
  fee: number | null;
  // Null when there is no rule or no fee to base it on.
  estimatedFine: number | null;
  cancellationDate: string | null;
  cancelled: boolean;
}

// Null while the license is still valid (expiry today or later).
export function getLateStatus(
  license: { authority: string | null | undefined; expiryDate: string },
  today: string,
  feeText?: string | null
): LateStatus | null {
  const daysLate = toUtcDay(today) - toUtcDay(license.expiryDate);
  if (!(daysLate > 0)) return null;

  const rule = lateRuleFor(license.authority);
  const fee = parseFee(feeText);
  const cancellationDate = rule ? addMonths(license.expiryDate, rule.cancelAfterMonths) : null;
  const cancelled = cancellationDate ? toUtcDay(today) >= toUtcDay(cancellationDate) : false;
  const finePeriods = rule ? Math.min(Math.ceil(daysLate / 30), rule.maxFinePeriods) : 0;
  const estimatedFine =
    rule && fee !== null ? Math.round(fee * (rule.finePercentPer30Days / 100) * finePeriods) : null;
  // With a cancellation date, the last follow-up is the cancellation
  // notice on that day, after the monthly ones before it.
  const monthly = Math.floor(daysLate / FOLLOW_UP_INTERVAL_DAYS);
  let maxFollowUps = GENERIC_MAX_FOLLOW_UPS;
  let followUpsDue = Math.min(monthly, maxFollowUps);
  if (cancellationDate) {
    const beforeCancel = Math.floor(
      (toUtcDay(cancellationDate) - 1 - toUtcDay(license.expiryDate)) / FOLLOW_UP_INTERVAL_DAYS
    );
    maxFollowUps = beforeCancel + 1;
    followUpsDue = cancelled ? maxFollowUps : Math.min(monthly, beforeCancel);
  }

  return {
    daysLate,
    followUpsDue,
    maxFollowUps,
    rule,
    finePeriods,
    fee,
    estimatedFine,
    cancellationDate,
    cancelled,
  };
}

export function formatAed(amount: number): string {
  return `AED ${amount.toLocaleString("en-US")}`;
}

// dd MMM yyyy, e.g. "09 Jun 2027".
export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// One-line summary for the dashboard row and detail page.
export function describeLateStatus(s: LateStatus): string {
  const parts: string[] = [];
  if (s.rule) {
    if (s.estimatedFine !== null) {
      parts.push(`Est. ${s.rule.authority} fine ${formatAed(s.estimatedFine)}`);
    } else {
      parts.push(`${s.rule.authority} fines ${s.rule.finePercentPer30Days}% of fee per 30 days`);
    }
    if (s.cancellationDate) {
      parts.push(
        s.cancelled
          ? `cancelled on ${formatShortDate(s.cancellationDate)}`
          : `cancelled on ${formatShortDate(s.cancellationDate)} if not renewed`
      );
    }
  } else {
    parts.push(`${s.daysLate} days overdue`);
  }
  return parts.join(" · ");
}
